ALTER TABLE public.pvp_battles ADD COLUMN is_group boolean NOT NULL DEFAULT false;
CREATE TABLE public.group_rooms(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, leader_id uuid NOT NULL REFERENCES public.profiles(id),
 capacity integer NOT NULL, min_level integer, max_level integer, gold integer NOT NULL DEFAULT 0, mode text NOT NULL,
 leader_side text NOT NULL, status text NOT NULL DEFAULT 'waiting', battle_id uuid REFERENCES public.pvp_battles(id),
 created_at timestamptz NOT NULL DEFAULT now(), start_at timestamptz NOT NULL DEFAULT now()+interval '180 seconds');
GRANT SELECT ON public.group_rooms TO authenticated; GRANT ALL ON public.group_rooms TO service_role;
ALTER TABLE public.group_rooms ENABLE ROW LEVEL SECURITY;
CREATE POLICY group_rooms_read ON public.group_rooms FOR SELECT TO authenticated USING (true);
CREATE TABLE public.group_members(
 room_id uuid NOT NULL REFERENCES public.group_rooms(id), user_id uuid NOT NULL REFERENCES public.profiles(id),
 team integer NOT NULL, paid integer NOT NULL DEFAULT 0, active boolean NOT NULL DEFAULT true, joined_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(room_id,user_id));
GRANT SELECT ON public.group_members TO authenticated; GRANT ALL ON public.group_members TO service_role;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY group_members_read ON public.group_members FOR SELECT TO authenticated USING (true);
CREATE UNIQUE INDEX group_one_waiting ON public.group_members(user_id) WHERE active;
CREATE INDEX group_rooms_status_idx ON public.group_rooms(status, created_at DESC);
CREATE INDEX group_rooms_battle_idx ON public.group_rooms(battle_id);

CREATE OR REPLACE FUNCTION public.group_cancel(_room uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 UPDATE public.profiles p SET gold=p.gold+m.paid FROM public.group_members m WHERE m.room_id=_room AND m.active AND m.user_id=p.id AND m.paid>0;
 UPDATE public.group_members SET active=false WHERE room_id=_room;
 UPDATE public.group_rooms SET status='cancelled' WHERE id=_room;
END $$;
REVOKE ALL ON FUNCTION public.group_cancel(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.group_try_start(_room uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r group_rooms; m record; s record; bid uuid; a uuid; d uuid; t0 boolean:=false; t1 boolean:=false;
BEGIN
 SELECT * INTO r FROM public.group_rooms WHERE id=_room AND status='waiting' FOR UPDATE;
 IF r.id IS NULL OR r.start_at>now() THEN RETURN; END IF;
 PERFORM 1 FROM public.profiles WHERE id IN(SELECT user_id FROM public.group_members WHERE room_id=_room AND active) ORDER BY id FOR UPDATE;
 -- busy members are refunded and removed
 FOR m IN SELECT * FROM public.group_members WHERE room_id=_room AND active LOOP
  IF public.pvp_current(m.user_id) IS NOT NULL OR EXISTS(SELECT 1 FROM public.mob_battles WHERE user_id=m.user_id AND status='active') OR EXISTS(SELECT 1 FROM public.dragon_members WHERE user_id=m.user_id AND active) OR EXISTS(SELECT 1 FROM public.zombie_members WHERE user_id=m.user_id AND active) THEN
   UPDATE public.profiles SET gold=gold+m.paid WHERE id=m.user_id;
   UPDATE public.group_members SET active=false WHERE room_id=_room AND user_id=m.user_id;
  END IF;
 END LOOP;
 SELECT user_id INTO a FROM public.group_members WHERE room_id=_room AND active AND team=0 ORDER BY (user_id=r.leader_id) DESC, joined_at LIMIT 1;
 SELECT user_id INTO d FROM public.group_members WHERE room_id=_room AND active AND team=1 ORDER BY joined_at LIMIT 1;
 IF a IS NULL OR d IS NULL THEN PERFORM public.group_cancel(_room); RETURN; END IF;
 INSERT INTO public.pvp_battles(attacker_id,defender_id,rank_reward,is_group)
  VALUES(a,d,public.pvp_rank_reward((SELECT side FROM public.profiles WHERE id=a),(SELECT side FROM public.profiles WHERE id=d)),true) RETURNING id INTO bid;
 FOR m IN SELECT * FROM public.group_members WHERE room_id=_room AND active ORDER BY team,joined_at LOOP
  SELECT * INTO s FROM public.player_battle_stats(m.user_id);
  INSERT INTO public.pvp_members(battle_id,user_id,team,hp,max_hp,stats,fighting)
   VALUES(bid,m.user_id,m.team,greatest(s.hp,1),greatest(s.hp,1),to_jsonb(s),m.user_id IN(a,d));
  INSERT INTO public.system_messages(user_id,body) VALUES(m.user_id,'Qrup döyüşü «'||r.name||'» başladı.');
 END LOOP;
 UPDATE public.group_members SET active=false WHERE room_id=_room;
 UPDATE public.group_rooms SET status='active',battle_id=bid WHERE id=_room;
END $$;
REVOKE ALL ON FUNCTION public.group_try_start(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.group_battle_payout() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r group_rooms; fund integer; winners integer;
BEGIN
 IF NOT NEW.is_group OR NEW.status<>'finished' OR OLD.status='finished' THEN RETURN NEW; END IF;
 SELECT * INTO r FROM public.group_rooms WHERE battle_id=NEW.id FOR UPDATE;
 IF r.id IS NULL OR r.status<>'active' THEN RETURN NEW; END IF;
 UPDATE public.group_rooms SET status='finished' WHERE id=r.id;
 IF r.gold=0 THEN RETURN NEW; END IF;
 SELECT coalesce(sum(gm.paid),0) INTO fund FROM public.group_members gm JOIN public.pvp_members pm ON pm.battle_id=NEW.id AND pm.user_id=gm.user_id WHERE gm.room_id=r.id;
 IF NEW.winner IS NULL THEN
  UPDATE public.profiles p SET gold=p.gold+gm.paid FROM public.group_members gm JOIN public.pvp_members pm ON pm.battle_id=NEW.id AND pm.user_id=gm.user_id WHERE gm.room_id=r.id AND p.id=gm.user_id;
 ELSE
  SELECT count(*) INTO winners FROM public.pvp_members WHERE battle_id=NEW.id AND team=NEW.winner;
  IF winners>0 THEN UPDATE public.profiles p SET gold=p.gold+fund/winners FROM public.pvp_members pm WHERE pm.battle_id=NEW.id AND pm.team=NEW.winner AND p.id=pm.user_id; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.group_battle_payout() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER group_battle_payout AFTER UPDATE OF status ON public.pvp_battles FOR EACH ROW EXECUTE FUNCTION public.group_battle_payout();

CREATE OR REPLACE FUNCTION public.group_battle_action(_action text,_room uuid DEFAULT NULL,_name text DEFAULT NULL,_capacity integer DEFAULT NULL,_min integer DEFAULT NULL,_max integer DEFAULT NULL,_gold integer DEFAULT NULL,_mode text DEFAULT NULL,_team integer DEFAULT NULL,_login text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p profiles; q profiles; r group_rooms; rid uuid; cnt integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 SELECT * INTO p FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 IF _action IN('create','join') THEN
  IF p.side='neytral' THEN RAISE EXCEPTION 'Neytral mövqedə döyüş mümkün deyil'; END IF;
  IF EXISTS(SELECT 1 FROM public.group_members WHERE user_id=p.id AND active) THEN RAISE EXCEPTION 'Siz artıq bir qrupdasınız'; END IF;
  IF public.pvp_current(p.id) IS NOT NULL OR EXISTS(SELECT 1 FROM public.mob_battles WHERE user_id=p.id AND status='active') OR EXISTS(SELECT 1 FROM public.dragon_members WHERE user_id=p.id AND active) OR EXISTS(SELECT 1 FROM public.zombie_members WHERE user_id=p.id AND active) THEN RAISE EXCEPTION 'Siz başqa döyüşdəsiniz'; END IF;
 END IF;
 IF _action='create' THEN
  _name:=btrim(coalesce(_name,''));
  IF length(_name) NOT BETWEEN 1 AND 30 THEN RAISE EXCEPTION 'Otağın adı 1-30 simvol olmalıdır'; END IF;
  IF _capacity NOT IN(4,6,8,10,12) THEN RAISE EXCEPTION 'Yanlış tutum'; END IF;
  IF _min IS NOT NULL AND _min NOT BETWEEN 1 AND 13 THEN RAISE EXCEPTION 'Yanlış minimum mərhələ'; END IF;
  IF _max IS NOT NULL AND _max NOT BETWEEN 1 AND 14 THEN RAISE EXCEPTION 'Yanlış maksimum mərhələ'; END IF;
  IF _min IS NOT NULL AND _max IS NOT NULL AND _min>_max THEN RAISE EXCEPTION 'Minimum mərhələ maksimumdan böyük ola bilməz'; END IF;
  IF coalesce(_gold,0) NOT IN(0,50,500,1000) THEN RAISE EXCEPTION 'Yanlış qızıl'; END IF;
  IF _mode NOT IN('vs','mixed') THEN RAISE EXCEPTION 'Yanlış döyüş növü'; END IF;
  IF (_min IS NOT NULL AND p.level<_min) OR (_max IS NOT NULL AND p.level>_max) THEN RAISE EXCEPTION 'Səviyyəniz bu otağa uyğun deyil'; END IF;
  IF p.gold<coalesce(_gold,0) THEN RAISE EXCEPTION 'Qızıl kifayət deyil'; END IF;
  INSERT INTO public.group_rooms(name,leader_id,capacity,min_level,max_level,gold,mode,leader_side) VALUES(_name,p.id,_capacity,_min,_max,coalesce(_gold,0),_mode,p.side) RETURNING id INTO rid;
  UPDATE public.profiles SET gold=gold-coalesce(_gold,0) WHERE id=p.id;
  INSERT INTO public.group_members(room_id,user_id,team,paid) VALUES(rid,p.id,0,coalesce(_gold,0));
  RETURN jsonb_build_object('room',rid);
 END IF;
 SELECT * INTO r FROM public.group_rooms WHERE id=_room FOR UPDATE;
 IF r.id IS NULL THEN RAISE EXCEPTION 'Otaq tapılmadı'; END IF;
 IF r.status<>'waiting' OR r.start_at<=now() THEN RAISE EXCEPTION 'Otaq artıq bağlanıb'; END IF;
 IF _action='join' THEN
  IF r.mode='vs' THEN _team:=CASE WHEN p.side=r.leader_side THEN 0 ELSE 1 END;
  ELSIF _team NOT IN(0,1) THEN RAISE EXCEPTION 'Komanda seçin'; END IF;
  IF (r.min_level IS NOT NULL AND p.level<r.min_level) OR (r.max_level IS NOT NULL AND p.level>r.max_level) THEN RAISE EXCEPTION 'Səviyyəniz bu otağa uyğun deyil'; END IF;
  SELECT count(*) INTO cnt FROM public.group_members WHERE room_id=r.id AND active AND team=_team;
  IF cnt>=r.capacity/2 THEN RAISE EXCEPTION 'Bu qrupda yer yoxdur'; END IF;
  IF p.gold<r.gold THEN RAISE EXCEPTION 'Qızıl kifayət deyil'; END IF;
  UPDATE public.profiles SET gold=gold-r.gold WHERE id=p.id;
  INSERT INTO public.group_members(room_id,user_id,team,paid) VALUES(r.id,p.id,_team,r.gold)
   ON CONFLICT(room_id,user_id) DO UPDATE SET team=EXCLUDED.team,paid=EXCLUDED.paid,active=true,joined_at=now();
  RETURN jsonb_build_object('room',r.id);
 ELSIF _action='leave' THEN
  IF NOT EXISTS(SELECT 1 FROM public.group_members WHERE room_id=r.id AND user_id=p.id AND active) THEN RAISE EXCEPTION 'Bu qrupda deyilsiniz'; END IF;
  IF p.id=r.leader_id THEN PERFORM public.group_cancel(r.id); RETURN jsonb_build_object('room',NULL); END IF;
  UPDATE public.profiles SET gold=gold+(SELECT paid FROM public.group_members WHERE room_id=r.id AND user_id=p.id) WHERE id=p.id;
  UPDATE public.group_members SET active=false WHERE room_id=r.id AND user_id=p.id;
  RETURN jsonb_build_object('room',NULL);
 ELSIF _action='invite' THEN
  IF NOT EXISTS(SELECT 1 FROM public.group_members WHERE room_id=r.id AND user_id=p.id AND active) THEN RAISE EXCEPTION 'Bu qrupda deyilsiniz'; END IF;
  SELECT * INTO q FROM public.profiles WHERE lower(login)=lower(btrim(coalesce(_login,'')));
  IF q.id IS NULL OR q.id=p.id THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
  INSERT INTO public.system_messages(user_id,body) VALUES(q.id,p.login||' sizi «'||r.name||'» qrup döyüşünə çağırır. Menyu → Qrup Döyüşləri.');
  RETURN jsonb_build_object('room',r.id);
 END IF;
 RAISE EXCEPTION 'Yanlış əməliyyat';
END $$;
REVOKE ALL ON FUNCTION public.group_battle_action(text,uuid,text,integer,integer,integer,integer,text,integer,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.group_battle_action(text,uuid,text,integer,integer,integer,integer,text,integer,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.group_battle_read(_room uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE x record; mine uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 FOR x IN SELECT id FROM public.group_rooms WHERE status='waiting' AND start_at<=now() LOOP PERFORM public.group_try_start(x.id); END LOOP;
 SELECT room_id INTO mine FROM public.group_members WHERE user_id=auth.uid() AND active LIMIT 1;
 RETURN jsonb_build_object('server_now',now(),'mine',mine,
  'active_battle',public.pvp_current(auth.uid()),
  'rooms',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'capacity',r.capacity,'min_level',r.min_level,'max_level',r.max_level,'gold',r.gold,'mode',r.mode,'leader_side',r.leader_side,'status',r.status,'battle_id',r.battle_id,'start_at',r.start_at,'leader',(SELECT login FROM public.profiles WHERE id=r.leader_id),'leader_id',r.leader_id,
   'fund',(SELECT coalesce(sum(paid),0) FROM public.group_members WHERE room_id=r.id AND active),
   'members',(SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',m.user_id,'team',m.team,'login',pr.login,'side',pr.side,'level',pr.level) ORDER BY m.joined_at),'[]') FROM public.group_members m JOIN public.profiles pr ON pr.id=m.user_id WHERE m.room_id=r.id AND m.active)) ORDER BY r.created_at DESC),'[]')
   FROM public.group_rooms r WHERE (_room IS NULL AND r.status='waiting') OR r.id=_room));
END $$;
REVOKE ALL ON FUNCTION public.group_battle_read(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.group_battle_read(uuid) TO authenticated;

DO $m$ DECLARE def text; BEGIN
 def:=pg_get_functiondef('public.pvp_action(text,uuid,uuid,uuid,integer,integer,integer)'::regprocedure);
 def:=replace(def,'ELSIF _action=''invite'' THEN','ELSIF _action=''invite'' THEN
  IF b.is_group THEN RAISE EXCEPTION ''Qrup döyüşündə kömək çağırmaq olmaz''; END IF;');
 EXECUTE def;
END $m$;