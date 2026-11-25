CREATE TABLE public.lottery_rounds (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','finished')),
 started_at timestamptz NOT NULL DEFAULT now(), closes_at timestamptz NOT NULL DEFAULT ((date_trunc('day',now() AT TIME ZONE 'Asia/Baku') + interval '1 day') AT TIME ZONE 'Asia/Baku'),
 fund bigint NOT NULL DEFAULT 0 CHECK(fund>=0), winner_id uuid REFERENCES public.profiles(id), winning_ticket integer,
 participants integer NOT NULL DEFAULT 0, ticket_count integer NOT NULL DEFAULT 0, fee_pct integer NOT NULL DEFAULT 0,
 prize bigint NOT NULL DEFAULT 0, burned bigint NOT NULL DEFAULT 0, finished_at timestamptz
);
GRANT SELECT ON public.lottery_rounds TO authenticated;
GRANT ALL ON public.lottery_rounds TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.lottery_rounds_number_seq TO service_role;
ALTER TABLE public.lottery_rounds ENABLE ROW LEVEL SECURITY;
CREATE POLICY lottery_rounds_read ON public.lottery_rounds FOR SELECT TO authenticated USING(true);
CREATE UNIQUE INDEX lottery_one_open ON public.lottery_rounds(status) WHERE status='open';
CREATE TABLE public.lottery_tickets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), round_id uuid NOT NULL REFERENCES public.lottery_rounds(id),
 user_id uuid NOT NULL REFERENCES public.profiles(id), ticket_no integer NOT NULL CHECK(ticket_no BETWEEN 1 AND 5),
 purchase_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(round_id,user_id,ticket_no)
);
GRANT SELECT ON public.lottery_tickets TO authenticated;
GRANT ALL ON public.lottery_tickets TO service_role;
ALTER TABLE public.lottery_tickets ENABLE ROW LEVEL SECURITY;
CREATE POLICY lottery_tickets_read ON public.lottery_tickets FOR SELECT TO authenticated USING(true);
CREATE INDEX lottery_purchase_lookup ON public.lottery_tickets(user_id,purchase_id);
CREATE FUNCTION public.lottery_fee(_participants integer) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT CASE WHEN _participants<2 THEN 0 WHEN _participants=2 THEN 20 WHEN _participants=3 THEN 35 ELSE 50 END $$;
CREATE FUNCTION public.lottery_random_index(_total integer) RETURNS integer LANGUAGE plpgsql VOLATILE SET search_path=public,extensions AS $$
DECLARE bytes bytea; value bigint; bound bigint;
BEGIN IF _total<1 THEN RAISE EXCEPTION 'Bilet yoxdur'; END IF;
 bound:=4294967296-(4294967296 % _total);
 LOOP bytes:=extensions.gen_random_bytes(4); value:=get_byte(bytes,0)::bigint*16777216+get_byte(bytes,1)::bigint*65536+get_byte(bytes,2)::bigint*256+get_byte(bytes,3); EXIT WHEN value<bound; END LOOP;
 RETURN (value % _total)::integer;
END $$;
CREATE FUNCTION public.lottery_settle() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.lottery_rounds; n integer; total integer; winner uuid; selected integer; fee integer; award bigint;
BEGIN
 PERFORM pg_advisory_xact_lock(74120951);
 SELECT * INTO r FROM lottery_rounds WHERE status='open' FOR UPDATE;
 IF NOT FOUND THEN INSERT INTO lottery_rounds DEFAULT VALUES; RETURN; END IF;
 IF r.closes_at>now() THEN RETURN; END IF;
 SELECT count(DISTINCT user_id)::integer,count(*)::integer INTO n,total FROM lottery_tickets WHERE round_id=r.id;
 IF n<2 THEN UPDATE lottery_rounds SET closes_at=((date_trunc('day',now() AT TIME ZONE 'Asia/Baku')+interval '1 day') AT TIME ZONE 'Asia/Baku') WHERE id=r.id; RETURN; END IF;
 selected:=lottery_random_index(total);
 SELECT user_id INTO winner FROM lottery_tickets WHERE round_id=r.id ORDER BY created_at,id OFFSET selected LIMIT 1;
 fee:=lottery_fee(n); award:=r.fund*(100-fee)/100;
 PERFORM 1 FROM profiles WHERE id=winner FOR UPDATE;
 UPDATE profiles SET gold=gold+award WHERE id=winner;
 UPDATE lottery_rounds SET status='finished',winner_id=winner,winning_ticket=selected+1,participants=n,ticket_count=total,fee_pct=fee,prize=award,burned=fund-award,finished_at=now() WHERE id=r.id;
 INSERT INTO lottery_rounds DEFAULT VALUES;
END $$;
CREATE FUNCTION public.lottery_read(_page integer DEFAULT 1) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.lottery_rounds; total integer; people integer; mine integer; pg integer:=greatest(1,least(coalesce(_page,1),100000));
BEGIN
 PERFORM assert_game_access(); IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF NOT EXISTS(SELECT 1 FROM lottery_rounds WHERE status='open' AND closes_at>now()) THEN PERFORM lottery_settle(); END IF;
 SELECT * INTO r FROM lottery_rounds WHERE status='open';
 SELECT count(*)::integer,count(DISTINCT user_id)::integer,count(*) FILTER(WHERE user_id=auth.uid())::integer INTO total,people,mine FROM lottery_tickets WHERE round_id=r.id;
 RETURN jsonb_build_object('round',to_jsonb(r),'server_now',now(),'total',total,'participants',people,'mine',mine,'fee_pct',lottery_fee(people),
 'players',coalesce((SELECT jsonb_agg(to_jsonb(v) ORDER BY v.tickets DESC,v.login) FROM (SELECT p.id,p.login,p.level,p.side,p.vip_until,count(*)::integer tickets FROM lottery_tickets t JOIN profiles p ON p.id=t.user_id WHERE t.round_id=r.id GROUP BY p.id) v),'[]'::jsonb),
 'history',coalesce((SELECT jsonb_agg(to_jsonb(v) ORDER BY v.finished_at DESC) FROM (SELECT h.*,p.login,p.level,p.side,p.vip_until,(SELECT count(*)::integer FROM lottery_tickets t WHERE t.round_id=h.id AND t.user_id=h.winner_id) winner_tickets FROM lottery_rounds h JOIN profiles p ON p.id=h.winner_id WHERE h.status='finished' ORDER BY h.finished_at DESC LIMIT 10 OFFSET (pg-1)*10) v),'[]'::jsonb),
 'history_count',(SELECT count(*)::integer FROM lottery_rounds WHERE status='finished'),'page',pg);
END $$;
CREATE FUNCTION public.lottery_buy(_round uuid,_quantity integer,_request uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.lottery_rounds; owned integer; balance integer; uid uuid:=auth.uid();
BEGIN
 PERFORM assert_game_access(); IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF _quantity IS NULL OR _quantity<1 OR _quantity>5 OR _request IS NULL THEN RAISE EXCEPTION '1–5 bilet seçin'; END IF;
 PERFORM pg_advisory_xact_lock(74120951);
 IF EXISTS(SELECT 1 FROM lottery_tickets WHERE user_id=uid AND purchase_id=_request) THEN RETURN; END IF;
 PERFORM lottery_settle(); SELECT * INTO r FROM lottery_rounds WHERE status='open' FOR UPDATE;
 IF r.id IS DISTINCT FROM _round THEN RAISE EXCEPTION 'Yeni tiraj başlayıb. Səhifəni yeniləyin'; END IF;
 SELECT count(*)::integer INTO owned FROM lottery_tickets WHERE round_id=r.id AND user_id=uid;
 IF owned+_quantity>5 THEN RAISE EXCEPTION 'Bu tirajda maksimum 5 bilet ala bilərsiniz'; END IF;
 SELECT gold INTO balance FROM profiles WHERE id=uid FOR UPDATE;
 IF NOT FOUND OR balance<_quantity*20000 THEN RAISE EXCEPTION 'Qızıl kifayət etmir'; END IF;
 IF r.fund+_quantity*20000>1000000000 THEN RAISE EXCEPTION 'Tiraj fondu həddə çatıb'; END IF;
 UPDATE profiles SET gold=gold-_quantity*20000 WHERE id=uid;
 INSERT INTO lottery_tickets(round_id,user_id,ticket_no,purchase_id) SELECT r.id,uid,owned+i,_request FROM generate_series(1,_quantity) i;
 UPDATE lottery_rounds SET fund=fund+_quantity*20000 WHERE id=r.id;
END $$;
REVOKE ALL ON FUNCTION public.lottery_fee(integer),public.lottery_random_index(integer),public.lottery_settle(),public.lottery_read(integer),public.lottery_buy(uuid,integer,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.lottery_read(integer),public.lottery_buy(uuid,integer,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.lottery_settle() TO service_role;
CREATE EXTENSION IF NOT EXISTS pg_cron;