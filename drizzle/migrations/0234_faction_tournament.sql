CREATE TABLE public.faction_tickets(
 event_at timestamptz NOT NULL,
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 paid integer NOT NULL,
 entered_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(event_at,user_id));
CREATE INDEX faction_tickets_user ON public.faction_tickets(user_id);
GRANT SELECT ON public.faction_tickets TO authenticated;
GRANT ALL ON public.faction_tickets TO service_role;
ALTER TABLE public.faction_tickets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read tournament tickets" ON public.faction_tickets FOR SELECT TO authenticated USING (true);

CREATE TABLE public.faction_tournaments(
 event_at timestamptz PRIMARY KEY,
 battle_id uuid REFERENCES public.pvp_battles(id) ON DELETE SET NULL,
 status text NOT NULL DEFAULT 'cancelled',
 winner_side text,
 finished_at timestamptz);
CREATE INDEX faction_tournaments_battle ON public.faction_tournaments(battle_id);
GRANT SELECT ON public.faction_tournaments TO authenticated;
GRANT ALL ON public.faction_tournaments TO service_role;
ALTER TABLE public.faction_tournaments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read tournament results" ON public.faction_tournaments FOR SELECT TO authenticated USING (true);

-- Sunday 23:30 Baku; the entry window lasts five minutes.
CREATE FUNCTION public.faction_tour_event(_at timestamptz DEFAULT now()) RETURNS timestamptz
LANGUAGE sql STABLE SET search_path TO 'public' AS $$
 SELECT e FROM (SELECT ((date_trunc('week', _at AT TIME ZONE 'Asia/Baku') + interval '6 days 23 hours 30 minutes' + k * interval '7 days') AT TIME ZONE 'Asia/Baku') AS e FROM generate_series(-1,1) k) s
 WHERE e + interval '5 minutes' > _at ORDER BY e LIMIT 1
$$;

CREATE FUNCTION public.faction_tour_start(_e timestamptz) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE m record; s record; bid uuid; a uuid; d uuid;
BEGIN
 IF _e + interval '5 minutes' > now() THEN RETURN; END IF;
 INSERT INTO public.faction_tournaments(event_at,status) VALUES(_e,'cancelled') ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN; END IF;
 PERFORM 1 FROM public.profiles WHERE id IN(SELECT user_id FROM public.faction_tickets WHERE event_at=_e) ORDER BY id FOR UPDATE;
 -- entrants who are busy elsewhere are refunded and left out
 FOR m IN SELECT t.user_id,t.paid FROM public.faction_tickets t WHERE t.event_at=_e AND t.entered_at IS NOT NULL AND (
    NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=t.user_id AND p.side IN('insan','vampir'))
    OR public.pvp_current(t.user_id) IS NOT NULL
    OR EXISTS(SELECT 1 FROM public.mob_battles WHERE user_id=t.user_id AND status='active')
    OR EXISTS(SELECT 1 FROM public.dragon_members WHERE user_id=t.user_id AND active)
    OR EXISTS(SELECT 1 FROM public.zombie_members WHERE user_id=t.user_id AND active)
    OR EXISTS(SELECT 1 FROM public.group_members gm JOIN public.group_rooms gr ON gr.id=gm.room_id WHERE gm.user_id=t.user_id AND gm.active AND gr.status='waiting')) LOOP
  UPDATE public.profiles SET gold=gold+m.paid WHERE id=m.user_id;
  UPDATE public.faction_tickets SET entered_at=NULL,paid=0 WHERE event_at=_e AND user_id=m.user_id;
  INSERT INTO public.system_messages(user_id,body) VALUES(m.user_id,'İnsan vs Vampir turniri başlayanda başqa döyüşdə idiniz. Bilet haqqı ('||m.paid||' Qızıl) geri qaytarıldı.');
 END LOOP;
 SELECT t.user_id INTO a FROM public.faction_tickets t JOIN public.profiles p ON p.id=t.user_id WHERE t.event_at=_e AND t.entered_at IS NOT NULL AND p.side='insan' ORDER BY t.entered_at,t.user_id LIMIT 1;
 SELECT t.user_id INTO d FROM public.faction_tickets t JOIN public.profiles p ON p.id=t.user_id WHERE t.event_at=_e AND t.entered_at IS NOT NULL AND p.side='vampir' ORDER BY t.entered_at,t.user_id LIMIT 1;
 IF a IS NULL OR d IS NULL THEN
  UPDATE public.profiles p SET gold=p.gold+t.paid FROM public.faction_tickets t WHERE t.event_at=_e AND t.user_id=p.id AND t.paid>0;
  INSERT INTO public.system_messages(user_id,body) SELECT user_id,'İnsan vs Vampir turniri baş tutmadı: tərəflərdən biri gəlmədi. Bilet haqqı ('||paid||' Qızıl) geri qaytarıldı.' FROM public.faction_tickets WHERE event_at=_e AND paid>0;
  UPDATE public.faction_tickets SET paid=0 WHERE event_at=_e;
  RETURN;
 END IF;
 INSERT INTO public.pvp_battles(attacker_id,defender_id,rank_reward,is_group)
  VALUES(a,d,public.pvp_rank_reward('insan','vampir'),true) RETURNING id INTO bid;
 FOR m IN SELECT t.user_id,p.side FROM public.faction_tickets t JOIN public.profiles p ON p.id=t.user_id WHERE t.event_at=_e AND t.entered_at IS NOT NULL ORDER BY p.side,t.entered_at,t.user_id LOOP
  SELECT * INTO s FROM public.player_battle_stats(m.user_id);
  INSERT INTO public.pvp_members(battle_id,user_id,team,hp,max_hp,stats,fighting)
   VALUES(bid,m.user_id,CASE m.side WHEN 'insan' THEN 0 ELSE 1 END,greatest(s.hp,1),greatest(s.hp,1),to_jsonb(s),m.user_id IN(a,d));
  INSERT INTO public.system_messages(user_id,body) VALUES(m.user_id,'İnsan vs Vampir turniri başladı.');
 END LOOP;
 UPDATE public.faction_tournaments SET status='active',battle_id=bid WHERE event_at=_e;
END $$;

CREATE FUNCTION public.faction_tour_reward() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t public.faction_tournaments; w text; m record;
BEGIN
 IF NOT NEW.is_group OR NEW.status<>'finished' OR OLD.status='finished' THEN RETURN NEW; END IF;
 SELECT * INTO t FROM public.faction_tournaments WHERE battle_id=NEW.id AND status='active' FOR UPDATE;
 IF t.event_at IS NULL THEN RETURN NEW; END IF;
 w:=CASE NEW.winner WHEN 0 THEN 'insan' WHEN 1 THEN 'vampir' END;
 UPDATE public.faction_tournaments SET status='finished',winner_side=w,finished_at=now() WHERE event_at=t.event_at;
 IF w IS NULL THEN RETURN NEW; END IF;
 FOR m IN SELECT user_id FROM public.pvp_members WHERE battle_id=NEW.id AND team=NEW.winner ORDER BY user_id LOOP
  UPDATE public.profiles SET gold=gold+50000,brilliant=brilliant+20,exp=exp+1000 WHERE id=m.user_id;
  PERFORM public.apply_level_up(m.user_id);
  INSERT INTO public.system_messages(user_id,body) VALUES(m.user_id,'Təbriklər! İnsan vs Vampir turnirində tərəfiniz qalib gəldi: +20 Brilliant, +1000 təcrübə, +50000 Qızıl.');
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER faction_tour_reward AFTER UPDATE OF status ON public.pvp_battles FOR EACH ROW EXECUTE FUNCTION public.faction_tour_reward();

CREATE FUNCTION public.faction_tour_read() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE e timestamptz:=public.faction_tour_event(); x record;
BEGIN PERFORM public.assert_game_access();
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 FOR x IN SELECT DISTINCT t.event_at FROM public.faction_tickets t WHERE t.event_at<e AND NOT EXISTS(SELECT 1 FROM public.faction_tournaments f WHERE f.event_at=t.event_at) LOOP
  PERFORM public.faction_tour_start(x.event_at);
 END LOOP;
 RETURN jsonb_build_object('server_now',now(),'event_at',e,'enter_until',e+interval '5 minutes',
  'ticket',EXISTS(SELECT 1 FROM public.faction_tickets WHERE event_at=e AND user_id=auth.uid()),
  'entered',EXISTS(SELECT 1 FROM public.faction_tickets WHERE event_at=e AND user_id=auth.uid() AND entered_at IS NOT NULL),
  'active_battle',public.pvp_current(auth.uid()),
  'running',(SELECT f.battle_id FROM public.faction_tournaments f WHERE f.status='active' ORDER BY f.event_at DESC LIMIT 1),
  'last',(SELECT jsonb_build_object('event_at',f.event_at,'winner_side',f.winner_side) FROM public.faction_tournaments f WHERE f.status='finished' ORDER BY f.event_at DESC LIMIT 1),
  'players',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'login',p.login,'level',p.level,'side',p.side,'vip_until',p.vip_until,'entered',t.entered_at IS NOT NULL) ORDER BY t.created_at,t.user_id),'[]'::jsonb)
   FROM public.faction_tickets t JOIN public.profiles p ON p.id=t.user_id WHERE t.event_at=e));
END $$;

CREATE FUNCTION public.faction_tour_buy() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE e timestamptz:=public.faction_tour_event(); p public.profiles;
BEGIN PERFORM public.assert_game_access();
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 SELECT * INTO p FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 IF p.level<3 THEN RAISE EXCEPTION 'Turnirə minimum 3-cü səviyyədən qoşulmaq olar'; END IF;
 IF p.side NOT IN('insan','vampir') THEN RAISE EXCEPTION 'Turnirə yalnız İnsan və Vampir mövqeləri qoşula bilər'; END IF;
 IF EXISTS(SELECT 1 FROM public.faction_tickets WHERE event_at=e AND user_id=p.id) THEN RAISE EXCEPTION 'Biletiniz artıq var'; END IF;
 IF p.gold<20000 THEN RAISE EXCEPTION 'Bilet üçün 20000 Qızıl lazımdır'; END IF;
 UPDATE public.profiles SET gold=gold-20000 WHERE id=p.id;
 INSERT INTO public.faction_tickets(event_at,user_id,paid) VALUES(e,p.id,20000);
END $$;

CREATE FUNCTION public.faction_tour_enter() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE e timestamptz:=public.faction_tour_event();
BEGIN PERFORM public.assert_game_access();
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 IF now()<e THEN RAISE EXCEPTION 'Turnirə giriş bazar günü saat 23:30-da açılır'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.faction_tickets WHERE event_at=e AND user_id=auth.uid()) THEN RAISE EXCEPTION 'Biletiniz yoxdur'; END IF;
 UPDATE public.faction_tickets SET entered_at=now() WHERE event_at=e AND user_id=auth.uid() AND entered_at IS NULL;
END $$;

REVOKE EXECUTE ON FUNCTION public.faction_tour_start(timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.faction_tour_reward() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.faction_tour_read() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.faction_tour_buy() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.faction_tour_enter() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.faction_tour_read() TO authenticated;
GRANT EXECUTE ON FUNCTION public.faction_tour_buy() TO authenticated;
GRANT EXECUTE ON FUNCTION public.faction_tour_enter() TO authenticated;