CREATE TABLE public.vip_castle_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES public.profiles(id),
 level integer NOT NULL, item_count integer NOT NULL CHECK(item_count BETWEEN 10 AND 15),
 started_at timestamptz NOT NULL DEFAULT now(), finishes_at timestamptz NOT NULL DEFAULT (now()+interval '10 hours'),
 next_entry_at timestamptz NOT NULL DEFAULT (now()+interval '24 hours'), claimed_at timestamptz,
 reward_items jsonb NOT NULL DEFAULT '[]'::jsonb
);
GRANT SELECT ON public.vip_castle_runs TO authenticated;
GRANT ALL ON public.vip_castle_runs TO service_role;
ALTER TABLE public.vip_castle_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY vip_castle_own_read ON public.vip_castle_runs FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE UNIQUE INDEX vip_castle_one_pending ON public.vip_castle_runs(user_id) WHERE claimed_at IS NULL;
CREATE INDEX vip_castle_latest ON public.vip_castle_runs(user_id,started_at DESC);
ALTER TABLE public.player_items ADD COLUMN vip_castle_run_id uuid REFERENCES public.vip_castle_runs(id);
CREATE OR REPLACE FUNCTION public.guard_bag_capacity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE consumes boolean; vip_reward boolean:=false;
BEGIN
 IF TG_TABLE_NAME='player_items' THEN
  consumes:=NOT NEW.equipped AND (TG_OP='INSERT' OR OLD.equipped OR OLD.user_id IS DISTINCT FROM NEW.user_id);
  IF TG_OP='INSERT' AND NEW.vip_castle_run_id IS NOT NULL THEN
   SELECT EXISTS(SELECT 1 FROM public.vip_castle_runs r WHERE r.id=NEW.vip_castle_run_id AND r.user_id=NEW.user_id AND r.user_id=auth.uid() AND r.claimed_at IS NULL AND r.finishes_at<=now() AND coalesce(current_setting('app.vip_castle_reward',true),'')=r.id::text) INTO vip_reward;
   IF NOT vip_reward THEN RAISE EXCEPTION 'VIP mükafatı təsdiqlənməyib'; END IF;
  END IF;
 ELSE consumes:=NEW.kind='stone' AND (TG_OP='INSERT' OR OLD.user_id IS DISTINCT FROM NEW.user_id OR OLD.kind IS DISTINCT FROM NEW.kind); END IF;
 IF consumes THEN
  PERFORM 1 FROM public.profiles WHERE id=NEW.user_id FOR UPDATE;
  IF NOT vip_reward AND public.bag_item_count(NEW.user_id)>=24 THEN RAISE EXCEPTION 'Çanta doludur (24)'; END IF;
 END IF;
 RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION public.guard_bag_capacity() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.vip_castle_action(_action text DEFAULT 'read') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE uid uuid:=auth.uid(); p public.profiles; r public.vip_castle_runs; it public.game_items; owned uuid; rar text; rewards jsonb:='[]'::jsonb; i integer;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF _action IS NULL OR _action NOT IN ('read','start','claim') THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
 IF _action='read' THEN SELECT * INTO p FROM public.profiles WHERE id=uid;
 ELSE SELECT * INTO p FROM public.profiles WHERE id=uid FOR UPDATE; END IF;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
 SELECT * INTO r FROM public.vip_castle_runs WHERE user_id=uid ORDER BY started_at DESC LIMIT 1;
 IF _action='start' THEN
  IF p.vip_until IS NULL OR p.vip_until<=now() THEN RAISE EXCEPTION 'Daxil olmaq üçün Vip statusu tələb olunur.'; END IF;
  IF r.id IS NOT NULL AND r.claimed_at IS NULL THEN RAISE EXCEPTION 'Oyunçunuz artıq qaladadır'; END IF;
  IF r.id IS NOT NULL AND r.next_entry_at>now() THEN RAISE EXCEPTION '24 saat tamam olmayıb'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.game_items WHERE level=p.level AND in_shop) THEN RAISE EXCEPTION 'Səviyyənizə uyğun əşyalar kataloqda yoxdur'; END IF;
  INSERT INTO public.vip_castle_runs(user_id,level,item_count) VALUES(uid,p.level,10+floor(random()*6)::integer) RETURNING * INTO r;
 ELSIF _action='claim' THEN
  IF r.id IS NULL THEN RAISE EXCEPTION 'Oyunçunuz qalaya göndərilməyib'; END IF;
  IF r.claimed_at IS NOT NULL THEN RAISE EXCEPTION 'Mükafat artıq götürülüb'; END IF;
  IF r.finishes_at>now() THEN RAISE EXCEPTION '10 saat tamam olmayıb'; END IF;
  PERFORM set_config('app.vip_castle_reward',r.id::text,true);
  FOR i IN 1..r.item_count LOOP
   SELECT * INTO it FROM public.game_items WHERE level=r.level AND in_shop ORDER BY random() LIMIT 1;
   IF it.id IS NULL THEN RAISE EXCEPTION 'Səviyyənizə uyğun əşyalar kataloqda yoxdur'; END IF;
   rar:=CASE WHEN random()<0.2 THEN 'green' ELSE 'blue' END;
   INSERT INTO public.player_items(user_id,item_id,price_paid,rarity,stats,finder_id,vip_castle_run_id) VALUES(uid,it.id,it.price_gold,rar,public.roll_item_stats(it,rar),uid,r.id) RETURNING id INTO owned;
   rewards:=rewards||jsonb_build_array(jsonb_build_object('id',owned,'name',it.name,'rarity',rar));
  END LOOP;
  PERFORM set_config('app.vip_castle_reward','',true);
  UPDATE public.profiles SET exp=exp+16000,gold=gold+5000,wins=wins+450 WHERE id=uid;
  PERFORM public.apply_level_up(uid);
  UPDATE public.vip_castle_runs SET claimed_at=now(),reward_items=rewards WHERE id=r.id RETURNING * INTO r;
 END IF;
 RETURN jsonb_build_object('server_now',now(),'vip',coalesce(p.vip_until>now(),false),'run',CASE WHEN r.id IS NULL THEN NULL ELSE to_jsonb(r) END);
END $function$;
REVOKE ALL ON FUNCTION public.vip_castle_action(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.vip_castle_action(text) TO authenticated;