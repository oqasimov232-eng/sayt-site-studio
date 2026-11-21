SET lock_timeout = '3s';
CREATE TABLE public.dragon_invites (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 group_id uuid NOT NULL REFERENCES public.dragon_groups(id) ON DELETE CASCADE,
 sender_id uuid NOT NULL REFERENCES public.profiles(id),
 recipient_id uuid NOT NULL REFERENCES public.profiles(id),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined')),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(group_id,recipient_id)
);
GRANT SELECT ON public.dragon_invites TO authenticated;
GRANT ALL ON public.dragon_invites TO service_role;
ALTER TABLE public.dragon_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY dragon_invites_own_read ON public.dragon_invites FOR SELECT TO authenticated USING (recipient_id=auth.uid() OR sender_id=auth.uid());
ALTER TABLE public.system_messages ADD COLUMN event_kind text NOT NULL DEFAULT 'other';
CREATE OR REPLACE FUNCTION public.system_notice_kind(_friend uuid, _body text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT CASE WHEN _friend IS NOT NULL THEN 'friend' WHEN _body LIKE '%auksionda % oyunçusuna % qızıla satdınız.' OR _body LIKE '%auksionda % oyunçusundan % qızıla aldınız.' THEN 'auction' ELSE 'other' END
$$;
UPDATE public.system_messages SET event_kind=public.system_notice_kind(friend_from,body);
CREATE OR REPLACE FUNCTION public.limit_system_notice() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 NEW.event_kind:=public.system_notice_kind(NEW.friend_from,NEW.body);
 IF NEW.event_kind='other' THEN RETURN NULL; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER limit_system_notice BEFORE INSERT ON public.system_messages FOR EACH ROW EXECUTE FUNCTION public.limit_system_notice();
CREATE OR REPLACE FUNCTION public.combat_invites_read(_kind text, _room uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); result jsonb;
BEGIN
 PERFORM public.assert_game_access();
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF _kind='dragon' THEN
  IF _room IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dragon_members WHERE group_id=_room AND user_id=uid) THEN RAISE EXCEPTION 'Qrup üzvü deyilsiniz'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'recipient_id',i.recipient_id,'status',i.status,'group_id',i.group_id,'group_name',g.name,'login',p.login)),'[]'::jsonb) INTO result
  FROM dragon_invites i JOIN dragon_groups g ON g.id=i.group_id JOIN profiles p ON p.id=i.sender_id
  WHERE CASE WHEN _room IS NOT NULL THEN i.group_id=_room ELSE i.recipient_id=uid AND i.status='pending' AND g.status='active' AND public.dragon_fight_open(g.created_at,g.hp,clock_timestamp()) END;
 ELSIF _kind='zombie' THEN
  IF _room IS NULL OR NOT EXISTS(SELECT 1 FROM zombie_members WHERE room_id=_room AND user_id=uid) THEN RAISE EXCEPTION 'Qrup üzvü deyilsiniz'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'recipient_id',recipient_id,'status',status)),'[]'::jsonb) INTO result FROM zombie_invites WHERE room_id=_room;
 ELSIF _kind='pvp' THEN
  IF _room IS NULL OR NOT EXISTS(SELECT 1 FROM pvp_members WHERE battle_id=_room AND user_id=uid) THEN RAISE EXCEPTION 'Döyüşdə iştirak etmirsiniz'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'recipient_id',recipient_id,'status',status)),'[]'::jsonb) INTO result FROM pvp_invitations WHERE battle_id=_room;
 ELSE RAISE EXCEPTION 'Yanlış dəvət növü'; END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.combat_invites_read(text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.combat_invites_read(text,uuid) TO authenticated,service_role;
DO $migration$
DECLARE def text; changed text;
BEGIN
 SELECT pg_get_functiondef('public.zombie_battle_result()'::regprocedure) INTO def;
 changed:=replace(def,'points=points+100','points=points+130');
 IF changed=def THEN RAISE EXCEPTION 'Zombi xal qaydası tapılmadı'; END IF; EXECUTE changed;
 SELECT pg_get_functiondef('public.zombie_action(text,uuid,text,integer,text,uuid,text,integer)'::regprocedure) INTO def;
 changed:=replace(def,'ON CONFLICT(room_id,recipient_id) DO UPDATE SET sender_id=uid,status=''pending'',created_at=now();','ON CONFLICT(room_id,recipient_id) DO UPDATE SET sender_id=uid,status=''pending'',created_at=now() WHERE zombie_invites.status=''declined'';');
 IF changed=def THEN RAISE EXCEPTION 'Zombi dəvəti tapılmadı'; END IF; EXECUTE changed;
 SELECT pg_get_functiondef('public.pvp_action(text,uuid,uuid,uuid,integer,integer,integer)'::regprocedure) INTO def;
 changed:=replace(def,'ON CONFLICT(battle_id,recipient_id) DO NOTHING;','ON CONFLICT(battle_id,recipient_id) DO UPDATE SET sender_id=EXCLUDED.sender_id,team=EXCLUDED.team,status=''pending'',created_at=now() WHERE pvp_invitations.status=''declined'';');
 IF changed=def THEN RAISE EXCEPTION 'PvP dəvəti tapılmadı'; END IF; EXECUTE changed;
 SELECT pg_get_functiondef('public.pvp_read(uuid)'::regprocedure) INTO def;
 changed:=replace(def,'AND NOT EXISTS(SELECT 1 FROM public.pvp_invitations i WHERE i.battle_id=bt.id AND i.recipient_id=q.id)','');
 IF changed=def THEN RAISE EXCEPTION 'PvP dəvət siyahısı tapılmadı'; END IF; EXECUTE changed;
 SELECT pg_get_functiondef('public.dragon_action(text,uuid,text,integer,integer,text,uuid,integer)'::regprocedure) INTO def;
 changed:=replace(def,'''create'',''join'',''shoot'',''leave'',''chat'',''invite'',''box''','''create'',''join'',''shoot'',''leave'',''chat'',''invite'',''box'',''accept'',''decline''');
 changed:=replace(changed,'IF _action IN (''create'',''join'',''invite'')','IF _action IN (''create'',''join'',''invite'',''accept'')');
 changed:=replace(changed,'IF _action IN (''join'',''shoot'',''chat'',''invite'')','IF _action IN (''join'',''shoot'',''chat'',''invite'',''accept'')');
 changed:=replace(changed,$old$IF _action='join' THEN$old$,$new$IF _action='decline' THEN UPDATE public.dragon_invites SET status='declined' WHERE group_id=g.id AND recipient_id=uid AND status='pending'; RETURN '{}'::jsonb; END IF;
 IF _action='accept' THEN
  IF NOT EXISTS(SELECT 1 FROM public.dragon_invites WHERE group_id=g.id AND recipient_id=uid AND status='pending') THEN RAISE EXCEPTION 'Dəvət tapılmadı'; END IF;
  _action:='join';
 END IF;
 IF _action='join' THEN$new$);
 changed:=replace(changed,'INSERT INTO dragon_members(group_id,user_id) VALUES(g.id,uid); RETURN','INSERT INTO dragon_members(group_id,user_id) VALUES(g.id,uid); UPDATE public.dragon_invites SET status=''accepted'' WHERE group_id=g.id AND recipient_id=uid AND status=''pending''; RETURN');
 changed:=replace(changed,'FROM game_items WHERE level=lvl','FROM game_items WHERE level=lvl AND _box<>5');
 changed:=replace(changed,$old$  SELECT login INTO nick FROM profiles WHERE id=uid;
  IF NOT EXISTS(SELECT 1 FROM system_messages WHERE user_id=_target AND body=nick||' sizi Dragon Castle — '||g.name||' qrupuna çağırır. Qorxulu Qalalar → Dragon Castle bölməsindən qoşulun.' AND created_at>now()-interval '5 minutes') THEN
   INSERT INTO system_messages(user_id,body) VALUES(_target,nick||' sizi Dragon Castle — '||g.name||' qrupuna çağırır. Qorxulu Qalalar → Dragon Castle bölməsindən qoşulun.');
  END IF;$old$,$new$  IF EXISTS(SELECT 1 FROM dragon_members WHERE group_id=g.id AND user_id=_target) THEN RAISE EXCEPTION 'Oyunçu artıq çağırılan qrupda iştirak edib'; END IF;
  INSERT INTO public.dragon_invites(group_id,sender_id,recipient_id) VALUES(g.id,uid,_target)
  ON CONFLICT(group_id,recipient_id) DO UPDATE SET sender_id=uid,status='pending',created_at=now() WHERE dragon_invites.status='declined';$new$);
 IF changed=def OR position('INSERT INTO public.dragon_invites' IN changed)=0 OR position('AND _box<>5' IN changed)=0 THEN RAISE EXCEPTION 'Draqon qaydaları tapılmadı'; END IF;
 EXECUTE changed;
END $migration$;
CREATE OR REPLACE FUNCTION public.player_leaderboard(_kind text)
RETURNS TABLE(id uuid,login text,level integer,side text,value bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE day_start timestamptz:=date_trunc('day',now() AT TIME ZONE 'Asia/Baku') AT TIME ZONE 'Asia/Baku';
BEGIN
 PERFORM public.assert_game_access();
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF _kind NOT IN('wins','rank','gold','brilliant','enemies','mobs','active') THEN RAISE EXCEPTION 'Yanlış reytinq'; END IF;
 RETURN QUERY WITH scores AS (
 SELECT p.id,p.login,p.level,p.side,p.player_number,CASE _kind
 WHEN 'wins' THEN p.wins::bigint WHEN 'rank' THEN p.rank_points::bigint WHEN 'gold' THEN p.gold::bigint WHEN 'brilliant' THEN p.brilliant::bigint
 WHEN 'enemies' THEN (SELECT count(*) FROM public.pvp_members m JOIN public.pvp_battles b ON b.id=m.battle_id WHERE m.user_id=p.id AND b.status='finished' AND b.winner=m.team AND p.side IN('insan','vampir') AND EXISTS(SELECT 1 FROM public.pvp_members opponent JOIN public.profiles enemy ON enemy.id=opponent.user_id WHERE opponent.battle_id=b.id AND opponent.team<>m.team AND enemy.side IN('insan','vampir') AND enemy.side<>p.side))
 WHEN 'mobs' THEN (SELECT count(*) FROM public.mob_battles b WHERE b.user_id=p.id AND b.status='won' AND b.completed_at>=day_start AND b.completed_at<day_start+interval '1 day') + 450*(SELECT count(*) FROM public.vip_castle_runs r WHERE r.user_id=p.id AND r.claimed_at>=day_start AND r.claimed_at<day_start+interval '1 day')
 WHEN 'active' THEN coalesce((SELECT pr.today_seconds::bigint FROM public.player_presence pr WHERE pr.user_id=p.id AND pr.today_date=(now() AT TIME ZONE 'Asia/Baku')::date),0::bigint) END AS score FROM public.profiles p)
 SELECT s.id,s.login,s.level,s.side,s.score FROM scores s WHERE _kind NOT IN('mobs','active','enemies') OR s.score>0 ORDER BY s.score DESC,s.player_number,s.id LIMIT CASE WHEN _kind='wins' THEN 30 ELSE 20 END;
END $$;