ALTER TABLE public.profiles ADD COLUMN shield_until timestamptz;
CREATE TABLE public.pvp_battles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), attacker_id uuid NOT NULL REFERENCES public.profiles(id), defender_id uuid NOT NULL REFERENCES public.profiles(id),
 status text NOT NULL DEFAULT 'active', winner integer, rank_reward integer NOT NULL, round integer NOT NULL DEFAULT 1,
 deadline timestamptz NOT NULL DEFAULT now()+interval '120 seconds', log jsonb NOT NULL DEFAULT '[]', created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz
);
GRANT SELECT ON public.pvp_battles TO authenticated;
GRANT ALL ON public.pvp_battles TO service_role;
ALTER TABLE public.pvp_battles ENABLE ROW LEVEL SECURITY;
CREATE POLICY pvp_participant_read ON public.pvp_battles FOR SELECT TO authenticated USING (attacker_id=auth.uid() OR defender_id=auth.uid());
CREATE TABLE public.pvp_members (
 battle_id uuid NOT NULL REFERENCES public.pvp_battles(id), user_id uuid NOT NULL REFERENCES public.profiles(id), team integer NOT NULL,
 hp integer NOT NULL, max_hp integer NOT NULL, stats jsonb NOT NULL, attack integer, defend integer, active boolean NOT NULL DEFAULT true,
 PRIMARY KEY(battle_id,user_id)
);
GRANT SELECT ON public.pvp_members TO authenticated;
GRANT ALL ON public.pvp_members TO service_role;
ALTER TABLE public.pvp_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY pvp_own_member_read ON public.pvp_members FOR SELECT TO authenticated USING (user_id=auth.uid());
CREATE UNIQUE INDEX pvp_one_active_room ON public.pvp_members(user_id) WHERE active;
CREATE TABLE public.pvp_invitations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), battle_id uuid NOT NULL REFERENCES public.pvp_battles(id), sender_id uuid NOT NULL REFERENCES public.profiles(id),
 recipient_id uuid NOT NULL REFERENCES public.profiles(id), team integer NOT NULL, status text NOT NULL DEFAULT 'pending', created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(battle_id,recipient_id)
);
GRANT SELECT ON public.pvp_invitations TO authenticated;
GRANT ALL ON public.pvp_invitations TO service_role;
ALTER TABLE public.pvp_invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY pvp_own_invitation_read ON public.pvp_invitations FOR SELECT TO authenticated USING (recipient_id=auth.uid() OR sender_id=auth.uid());
CREATE OR REPLACE FUNCTION public.pvp_current(_user uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT m.battle_id FROM public.pvp_members m JOIN public.pvp_battles b ON b.id=m.battle_id WHERE m.user_id=_user AND m.active AND b.status='active' LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.pvp_current(uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.pvp_rank_reward(_a text,_b text) RETURNS integer LANGUAGE sql IMMUTABLE AS $$ SELECT CASE WHEN _a=_b THEN 1 ELSE 4 END $$;
CREATE OR REPLACE FUNCTION public.pvp_help_allowed(_side text,_level integer,_helper_side text,_helper_level integer) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT _side=_helper_side AND abs(_level-_helper_level)<=1 $$;
CREATE OR REPLACE FUNCTION public.pvp_finish(_battle uuid,_winner integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b pvp_battles;
BEGIN
 SELECT * INTO b FROM public.pvp_battles WHERE id=_battle AND status='active' FOR UPDATE;
 IF b.id IS NULL THEN RETURN; END IF;
 UPDATE public.pvp_battles SET status='finished',winner=_winner,completed_at=now() WHERE id=_battle;
 UPDATE public.profiles p SET rank_points=p.rank_points+CASE WHEN m.team=_winner THEN b.rank_reward ELSE 0 END,
 wins=p.wins+CASE WHEN m.team=_winner THEN 1 ELSE 0 END,
 losses=p.losses+CASE WHEN _winner IS NOT NULL AND m.team<>_winner THEN 1 ELSE 0 END,
 draws=p.draws+CASE WHEN _winner IS NULL THEN 1 ELSE 0 END
 FROM public.pvp_members m WHERE m.battle_id=_battle AND m.user_id=p.id;
 UPDATE public.pvp_members SET active=false WHERE battle_id=_battle;
 UPDATE public.pvp_invitations SET status='expired' WHERE battle_id=_battle AND status='pending';
END $$;
REVOKE ALL ON FUNCTION public.pvp_finish(uuid,integer) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.pvp_resolve(_battle uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b pvp_battles; a pvp_members; d pvp_members; dmg integer; critical boolean; lines jsonb:='[]'; z text[]:=ARRAY['Başa','Sinəyə','Gövdəyə','Ayağa']; an text; dn text; h0 integer; h1 integer;
BEGIN
 SELECT * INTO b FROM public.pvp_battles WHERE id=_battle AND status='active' FOR UPDATE;
 IF b.id IS NULL THEN RETURN; END IF;
 IF b.deadline>now() AND EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=_battle AND hp>0 AND attack IS NULL) THEN RETURN; END IF;
 IF b.deadline<=now() THEN
  FOR a IN SELECT * FROM public.pvp_members WHERE battle_id=_battle AND hp>0 AND attack IS NULL LOOP
   SELECT login INTO an FROM public.profiles WHERE id=a.user_id;
   lines:=lines||to_jsonb(an||' vaxtında zərbə seçmədi.');
   UPDATE public.pvp_members SET hp=0 WHERE battle_id=_battle AND user_id=a.user_id;
  END LOOP;
 END IF;
 FOR a IN SELECT * FROM public.pvp_members WHERE battle_id=_battle AND hp>0 AND attack IS NOT NULL ORDER BY user_id LOOP
  SELECT * INTO d FROM public.pvp_members WHERE battle_id=_battle AND team<>a.team AND hp>0 ORDER BY user_id LIMIT 1;
  IF d.user_id IS NULL THEN CONTINUE; END IF;
  SELECT login INTO an FROM public.profiles WHERE id=a.user_id;
  SELECT login INTO dn FROM public.profiles WHERE id=d.user_id;
  IF a.attack=d.defend OR a.attack=(d.defend+1)%4 THEN
   lines:=lines||to_jsonb(an||' vurdu '||z[a.attack+1]||', '||dn||' zərbəni dəf etdi');
  ELSIF (a.stats->>'dodge')::integer<(d.stats->>'dodge')::integer AND random()<0.5 THEN
   lines:=lines||to_jsonb(an||' vurdu '||z[a.attack+1]||', '||dn||' yayındı');
  ELSE
   dmg:=(a.stats->>'dmin')::integer+floor(random()*(greatest((a.stats->>'dmax')::integer-(a.stats->>'dmin')::integer,0)+1))::integer;
   critical:=(a.stats->>'crit')::integer>(d.stats->>'acrit')::integer AND random()<0.5;
   IF critical THEN dmg:=dmg+(a.stats->>'crit')::integer; END IF;
   dmg:=greatest(dmg-(d.stats->>'def')::integer,1);
   UPDATE public.pvp_members SET hp=greatest(hp-dmg,0) WHERE battle_id=_battle AND user_id=d.user_id RETURNING hp INTO d.hp;
   lines:=lines||to_jsonb(an||' vurdu '||z[a.attack+1]||' '||dmg||CASE WHEN critical THEN '(krit)' ELSE '' END||', '||dn||' ('||d.hp||'/'||d.max_hp||')');
  END IF;
 END LOOP;
 SELECT coalesce(sum(hp) FILTER(WHERE team=0),0),coalesce(sum(hp) FILTER(WHERE team=1),0) INTO h0,h1 FROM public.pvp_members WHERE battle_id=_battle;
 UPDATE public.pvp_battles SET log=jsonb_build_array(jsonb_build_object('round',b.round,'lines',lines))||log WHERE id=_battle;
 IF h0=0 OR h1=0 THEN PERFORM public.pvp_finish(_battle,CASE WHEN h0=0 AND h1=0 THEN NULL WHEN h0=0 THEN 1 ELSE 0 END);
 ELSE
  UPDATE public.pvp_battles SET round=round+1,deadline=now()+interval '120 seconds' WHERE id=_battle;
  UPDATE public.pvp_members SET attack=NULL,defend=NULL WHERE battle_id=_battle;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.pvp_resolve(uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.shield_status(_target uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE u timestamptz;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 SELECT shield_until INTO u FROM public.profiles WHERE id=_target;
 RETURN jsonb_build_object('until',u,'server_now',now());
END $$;
REVOKE ALL ON FUNCTION public.shield_status(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.shield_status(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.shield_action(_action text,_value integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p profiles; cost integer; u timestamptz;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 PERFORM pg_advisory_xact_lock(731126);
 SELECT * INTO p FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 IF public.pvp_current(p.id) IS NOT NULL THEN RAISE EXCEPTION 'Döyüş zamanı qalxan dəyişdirilə bilməz'; END IF;
 IF _action='buy' THEN
  cost:=CASE _value WHEN 1 THEN 5000 WHEN 3 THEN 50000 WHEN 24 THEN 50000 END;
  IF cost IS NULL THEN RAISE EXCEPTION 'Yanlış müddət'; END IF;
  u:=greatest(now(),coalesce(p.shield_until,now()))+make_interval(hours=>_value);
 ELSIF _action='open' THEN
  cost:=CASE _value WHEN 30 THEN 10000 WHEN 10 THEN 50000 WHEN 0 THEN 100000 END;
  IF cost IS NULL THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
  IF p.shield_until IS NULL OR p.shield_until<=now() THEN RAISE EXCEPTION 'Qalxan aktiv deyil'; END IF;
  u:=now()+make_interval(mins=>_value);
  IF u>=p.shield_until THEN RAISE EXCEPTION 'Qalxanın qalan vaxtı artıq daha azdır'; END IF;
 ELSE RAISE EXCEPTION 'Yanlış əməliyyat'; END IF;
 IF p.gold<cost THEN RAISE EXCEPTION 'Qızıl kifayət deyil'; END IF;
 UPDATE public.profiles SET gold=gold-cost,shield_until=u WHERE id=p.id;
 RETURN jsonb_build_object('until',u,'server_now',now());
END $$;
REVOKE ALL ON FUNCTION public.shield_action(text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.shield_action(text,integer) TO authenticated;
CREATE OR REPLACE FUNCTION public.pvp_action(_action text,_target uuid DEFAULT NULL,_battle uuid DEFAULT NULL,_invitation uuid DEFAULT NULL,_attack integer DEFAULT NULL,_defend integer DEFAULT NULL,_round integer DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p profiles; q profiles; b pvp_battles; m pvp_members; inv pvp_invitations; s record; bid uuid; t integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 PERFORM pg_advisory_xact_lock(731126);
 IF _action='start' THEN
  IF _target IS NULL OR _target=auth.uid() THEN RAISE EXCEPTION 'Yanlış rəqib'; END IF;
  PERFORM 1 FROM public.profiles WHERE id IN(auth.uid(),_target) ORDER BY id FOR UPDATE;
  SELECT * INTO p FROM public.profiles WHERE id=auth.uid(); SELECT * INTO q FROM public.profiles WHERE id=_target;
  IF q.id IS NULL THEN RAISE EXCEPTION 'Rəqib tapılmadı'; END IF;
  IF q.side='neytral' OR p.side='neytral' THEN RAISE EXCEPTION 'Neytral mövqedə döyüş mümkün deyil'; END IF;
  IF q.shield_until>now() OR p.shield_until>now() THEN RAISE EXCEPTION 'Qalxan aktivdir. Hücum mümkün deyil'; END IF;
  IF public.pvp_current(p.id) IS NOT NULL OR public.pvp_current(q.id) IS NOT NULL THEN RAISE EXCEPTION 'Oyunçu artıq döyüşdədir'; END IF;
  IF EXISTS(SELECT 1 FROM public.mob_battles WHERE user_id IN(p.id,q.id) AND status='active') OR EXISTS(SELECT 1 FROM public.dragon_members WHERE user_id IN(p.id,q.id) AND active) OR EXISTS(SELECT 1 FROM public.zombie_members WHERE user_id IN(p.id,q.id) AND active) THEN RAISE EXCEPTION 'Oyunçu başqa döyüşdədir'; END IF;
  INSERT INTO public.pvp_battles(attacker_id,defender_id,rank_reward) VALUES(p.id,q.id,public.pvp_rank_reward(p.side,q.side)) RETURNING id INTO bid;
  SELECT * INTO s FROM public.player_battle_stats(p.id);
  INSERT INTO public.pvp_members(battle_id,user_id,team,hp,max_hp,stats) VALUES(bid,p.id,0,greatest(s.hp,1),greatest(s.hp,1),to_jsonb(s));
  SELECT * INTO s FROM public.player_battle_stats(q.id);
  INSERT INTO public.pvp_members(battle_id,user_id,team,hp,max_hp,stats) VALUES(bid,q.id,1,greatest(s.hp,1),greatest(s.hp,1),to_jsonb(s));
  INSERT INTO public.system_messages(user_id,body) VALUES(q.id,p.login||' sizə hücum etdi. Döyüş otağı açıldı.');
  RETURN jsonb_build_object('battle',bid);
 END IF;
 IF _action IN('accept','decline') THEN
  SELECT * INTO inv FROM public.pvp_invitations WHERE id=_invitation AND recipient_id=auth.uid() AND status='pending' FOR UPDATE;
  IF inv.id IS NULL THEN RAISE EXCEPTION 'Çağırış tapılmadı'; END IF;
  _battle:=inv.battle_id;
 END IF;
 SELECT * INTO b FROM public.pvp_battles WHERE id=_battle AND status='active' FOR UPDATE;
 IF b.id IS NULL THEN RAISE EXCEPTION 'Döyüş artıq bitib'; END IF;
 PERFORM public.pvp_resolve(b.id);
 IF NOT EXISTS(SELECT 1 FROM public.pvp_battles WHERE id=b.id AND status='active') THEN RETURN jsonb_build_object('battle',b.id); END IF;
 SELECT * INTO b FROM public.pvp_battles WHERE id=b.id;
 IF _action='decline' THEN UPDATE public.pvp_invitations SET status='declined' WHERE id=inv.id; RETURN jsonb_build_object('battle',NULL); END IF;
 IF _action='accept' THEN
  PERFORM 1 FROM public.profiles WHERE id IN(auth.uid(),inv.sender_id) ORDER BY id FOR UPDATE;
  SELECT * INTO p FROM public.profiles WHERE id=inv.sender_id; SELECT * INTO q FROM public.profiles WHERE id=auth.uid();
  IF NOT public.pvp_help_allowed(p.side,p.level,q.side,q.level) OR q.shield_until>now() OR public.pvp_current(q.id) IS NOT NULL THEN RAISE EXCEPTION 'Döyüşə qoşulmaq mümkün deyil'; END IF;
  IF EXISTS(SELECT 1 FROM public.mob_battles WHERE user_id=q.id AND status='active') OR EXISTS(SELECT 1 FROM public.dragon_members WHERE user_id=q.id AND active) OR EXISTS(SELECT 1 FROM public.zombie_members WHERE user_id=q.id AND active) THEN RAISE EXCEPTION 'Başqa döyüşdəsiniz'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=b.id AND user_id=p.id AND hp>0) THEN RAISE EXCEPTION 'Çağıran artıq məğlub olub'; END IF;
  SELECT * INTO s FROM public.player_battle_stats(q.id);
  INSERT INTO public.pvp_members(battle_id,user_id,team,hp,max_hp,stats) VALUES(b.id,q.id,inv.team,greatest(s.hp,1),greatest(s.hp,1),to_jsonb(s));
  UPDATE public.pvp_invitations SET status='accepted' WHERE id=inv.id;
  RETURN jsonb_build_object('battle',b.id);
 END IF;
 SELECT * INTO m FROM public.pvp_members WHERE battle_id=b.id AND user_id=auth.uid() AND hp>0;
 IF m.user_id IS NULL THEN RAISE EXCEPTION 'Döyüşdə iştirak etmirsiniz'; END IF;
 IF _action='hit' THEN
  IF _round IS NULL OR _round<>b.round THEN RAISE EXCEPTION 'Raund dəyişib. Səhifəni yeniləyin'; END IF;
  IF _attack IS NULL OR _defend IS NULL OR _attack NOT BETWEEN 0 AND 3 OR _defend NOT BETWEEN 0 AND 3 THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
  IF m.attack IS NOT NULL THEN RAISE EXCEPTION 'Bu raundda artıq seçim etmisiniz'; END IF;
  UPDATE public.pvp_members SET attack=_attack,defend=_defend WHERE battle_id=b.id AND user_id=auth.uid();
  PERFORM public.pvp_resolve(b.id);
 ELSIF _action='invite' THEN
  SELECT * INTO p FROM public.profiles WHERE id=auth.uid(); SELECT * INTO q FROM public.profiles WHERE id=_target;
  IF q.id IS NULL OR q.id=p.id OR NOT public.pvp_help_allowed(p.side,p.level,q.side,q.level) OR q.shield_until>now() OR public.pvp_current(q.id) IS NOT NULL THEN RAISE EXCEPTION 'Uyğun köməkçi deyil'; END IF;
  INSERT INTO public.pvp_invitations(battle_id,sender_id,recipient_id,team) VALUES(b.id,p.id,q.id,m.team) ON CONFLICT(battle_id,recipient_id) DO NOTHING;
 ELSE RAISE EXCEPTION 'Yanlış əməliyyat'; END IF;
 RETURN jsonb_build_object('battle',b.id);
END $$;
REVOKE ALL ON FUNCTION public.pvp_action(text,uuid,uuid,uuid,integer,integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pvp_action(text,uuid,uuid,uuid,integer,integer,integer) TO authenticated;
CREATE OR REPLACE FUNCTION public.pvp_read(_battle uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE bid uuid; b pvp_battles; m pvp_members; p profiles; members jsonb:='[]'; candidates jsonb:='[]'; invites jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 PERFORM pg_advisory_xact_lock(731126);
 bid:=public.pvp_current(auth.uid());
 IF bid IS NOT NULL THEN PERFORM public.pvp_resolve(bid); END IF;
 bid:=public.pvp_current(auth.uid());
 IF _battle IS NOT NULL THEN
  IF NOT EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=_battle AND user_id=auth.uid()) THEN RAISE EXCEPTION 'Bu döyüş sizin deyil'; END IF;
  SELECT * INTO b FROM public.pvp_battles WHERE id=_battle;
  SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',x.user_id,'team',x.team,'hp',x.hp,'max_hp',x.max_hp,'attack',CASE WHEN x.user_id=auth.uid() THEN x.attack ELSE NULL END,'defend',CASE WHEN x.user_id=auth.uid() THEN x.defend ELSE NULL END,'login',p.login,'side',p.side,'level',p.level) ORDER BY x.team,x.user_id),'[]') INTO members FROM public.pvp_members x JOIN public.profiles p ON p.id=x.user_id WHERE x.battle_id=_battle;
  SELECT * INTO m FROM public.pvp_members WHERE battle_id=_battle AND user_id=auth.uid();
  SELECT * INTO p FROM public.profiles WHERE id=auth.uid();
  IF b.status='active' AND m.hp>0 THEN
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',q.id,'login',q.login,'side',q.side,'level',q.level)),'[]') INTO candidates FROM public.profiles q JOIN public.player_presence pr ON pr.user_id=q.id
   WHERE q.id<>p.id AND public.pvp_help_allowed(p.side,p.level,q.side,q.level) AND coalesce(q.shield_until,now())<=now() AND public.pvp_current(q.id) IS NULL AND pr.last_seen>now()-interval '90 seconds'
   AND NOT EXISTS(SELECT 1 FROM public.pvp_invitations i WHERE i.battle_id=b.id AND i.recipient_id=q.id);
  END IF;
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'battle_id',i.battle_id,'login',p.login)),'[]') INTO invites FROM public.pvp_invitations i JOIN public.pvp_battles bt ON bt.id=i.battle_id JOIN public.profiles p ON p.id=i.sender_id WHERE i.recipient_id=auth.uid() AND i.status='pending' AND bt.status='active';
 RETURN jsonb_build_object('server_now',now(),'active',bid,'battle',CASE WHEN b.id IS NULL THEN NULL ELSE to_jsonb(b) END,'members',members,'candidates',candidates,'invitations',invites);
END $$;
REVOKE ALL ON FUNCTION public.pvp_read(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pvp_read(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.guard_pvp_other_battle() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF public.pvp_current(NEW.user_id) IS NOT NULL THEN RAISE EXCEPTION 'Əvvəlcə oyunçulararası döyüş bitməlidir'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_pvp_other_battle() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER no_mob_during_pvp BEFORE INSERT ON public.mob_battles FOR EACH ROW EXECUTE FUNCTION public.guard_pvp_other_battle();
CREATE TRIGGER no_dragon_during_pvp BEFORE INSERT OR UPDATE OF active ON public.dragon_members FOR EACH ROW WHEN(NEW.active) EXECUTE FUNCTION public.guard_pvp_other_battle();
CREATE TRIGGER no_zombie_during_pvp BEFORE INSERT OR UPDATE OF active ON public.zombie_members FOR EACH ROW WHEN(NEW.active) EXECUTE FUNCTION public.guard_pvp_other_battle();