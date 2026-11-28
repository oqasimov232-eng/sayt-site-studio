CREATE OR REPLACE FUNCTION public.arena_read() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.assert_game_access();
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object(
  'id',x.id,'user_id',x.user_id,'player_hp',x.player_hp,'player_max',x.player_max,'mob_hp',x.mob_hp,'mob_max',x.mob_max,'vip',x.vip,'created_at',x.created_at,
  'profile',jsonb_build_object('id',p.id,'login',p.login,'level',p.level,'side',p.side),
  'mob',jsonb_build_object('id',x.mob_id,'name',x.mob_name,'level',x.mob_level)
 ) ORDER BY x.created_at DESC),'[]'::jsonb) INTO result
 FROM (
  SELECT mb.id,mb.user_id,mb.player_hp,mb.player_max,mb.mob_hp,mb.mob_max,mb.created_at,false AS vip,gm.id AS mob_id,gm.name AS mob_name,gm.level AS mob_level
  FROM public.mob_battles mb JOIN public.game_mobs gm ON gm.id=mb.mob_id
  WHERE mb.status='active' AND mb.created_at>now()-interval '10 minutes'
  UNION ALL
  SELECT r.id,r.user_id,NULL,NULL,NULL,NULL,r.started_at,true,gm.id,gm.name,gm.level
  FROM public.vip_castle_runs r JOIN public.profiles rp ON rp.id=r.user_id
  JOIN LATERAL (SELECT gm.id,gm.name,gm.level FROM public.game_mobs gm WHERE gm.level=rp.level ORDER BY md5(r.id::text||gm.id::text) LIMIT 1) gm ON true
  WHERE r.claimed_at IS NULL AND r.started_at<=now() AND r.finishes_at>now()
 ) x JOIN public.profiles p ON p.id=x.user_id;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.arena_read() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.arena_read() TO authenticated;

CREATE OR REPLACE FUNCTION public.pvp_watch_read(_battle uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE bt public.pvp_battles; members jsonb:='[]'::jsonb;
BEGIN
 PERFORM public.assert_game_access();
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 SELECT * INTO bt FROM public.pvp_battles WHERE id=_battle;
 IF bt.id IS NULL THEN RAISE EXCEPTION 'Döyüş tapılmadı'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',m.user_id,'team',m.team,'hp',m.hp,'dead_hp',m.dead_hp,'max_hp',m.max_hp,'fighting',m.fighting,'switched_at',m.switched_at,'login',p.login,'side',p.side,'level',p.level) ORDER BY m.team,m.user_id),'[]'::jsonb) INTO members
 FROM public.pvp_members m JOIN public.profiles p ON p.id=m.user_id WHERE m.battle_id=bt.id;
 RETURN jsonb_build_object('server_now',now(),'battle',to_jsonb(bt),'members',members);
END $$;
REVOKE ALL ON FUNCTION public.pvp_watch_read(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pvp_watch_read(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.pvp_assist_join(_battle uuid,_target uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b public.pvp_battles; target_member public.pvp_members; p public.profiles; q public.profiles; s record;
BEGIN
 PERFORM public.assert_game_access();
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 IF _target IS NULL OR _target=auth.uid() THEN RAISE EXCEPTION 'Kömək ediləcək oyunçunu seçin'; END IF;
 SELECT * INTO b FROM public.pvp_battles WHERE id=_battle AND status='active' FOR UPDATE;
 IF b.id IS NULL THEN RAISE EXCEPTION 'Döyüş artıq bitib'; END IF;
 PERFORM public.pvp_resolve(b.id);
 SELECT * INTO b FROM public.pvp_battles WHERE id=_battle;
 IF b.status<>'active' THEN RAISE EXCEPTION 'Döyüş artıq bitib'; END IF;
 IF b.is_duel OR b.is_group THEN RAISE EXCEPTION 'Bu döyüşə birbaşa köməkçi qoşula bilməz'; END IF;
 IF _target NOT IN(b.attacker_id,b.defender_id) THEN RAISE EXCEPTION 'Yalnız hücum edən və ya hücuma məruz qalan seçilə bilər'; END IF;
 SELECT * INTO target_member FROM public.pvp_members WHERE battle_id=b.id AND user_id=_target AND active AND hp>0;
 IF target_member.user_id IS NULL THEN RAISE EXCEPTION 'Seçilən oyunçu artıq döyüşdə deyil'; END IF;
 PERFORM 1 FROM public.profiles WHERE id IN(auth.uid(),_target) ORDER BY id FOR UPDATE;
 SELECT * INTO p FROM public.profiles WHERE id=_target;
 SELECT * INTO q FROM public.profiles WHERE id=auth.uid();
 IF NOT public.pvp_help_allowed(p.side,p.level,q.side,q.level) THEN RAISE EXCEPTION 'Köməkçi seçilən oyunçu ilə eyni mövqedə və ən çox 1 səviyyə fərqi ilə olmalıdır'; END IF;
 IF q.shield_until>now() OR public.pvp_current(q.id) IS NOT NULL THEN RAISE EXCEPTION 'Döyüşə qoşulmaq mümkün deyil'; END IF;
 IF EXISTS(SELECT 1 FROM public.mob_battles WHERE user_id=q.id AND status='active') OR EXISTS(SELECT 1 FROM public.dragon_members WHERE user_id=q.id AND active) OR EXISTS(SELECT 1 FROM public.zombie_members WHERE user_id=q.id AND active) THEN RAISE EXCEPTION 'Başqa döyüşdəsiniz'; END IF;
 IF EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=b.id AND user_id=q.id) THEN RAISE EXCEPTION 'Siz artıq bu döyüşdəsiniz'; END IF;
 SELECT * INTO s FROM public.player_battle_stats(q.id);
 INSERT INTO public.pvp_members(battle_id,user_id,team,hp,max_hp,stats,fighting) VALUES(b.id,q.id,target_member.team,greatest(s.hp,1),greatest(s.hp,1),to_jsonb(s),false);
 RETURN jsonb_build_object('battle',b.id);
END $$;
REVOKE ALL ON FUNCTION public.pvp_assist_join(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pvp_assist_join(uuid,uuid) TO authenticated;

DO $$
DECLARE def text; anchor text;
BEGIN
 SELECT pg_get_functiondef('public.dragon_read(uuid)'::regprocedure) INTO def;
 anchor:='ORDER BY c.created_at DESC LIMIT 50';
 IF position(anchor IN def)=0 THEN RAISE EXCEPTION 'Dragon chat read anchor missing'; END IF;
 EXECUTE replace(def,anchor,'ORDER BY c.created_at DESC LIMIT 5');
 SELECT pg_get_functiondef('public.dragon_action(text,uuid,text,integer,integer,text,uuid,integer)'::regprocedure) INTO def;
 anchor:='INSERT INTO dragon_chat(group_id,user_id,body) VALUES(g.id,uid,btrim(_body)) RETURNING id INTO chat_id;';
 IF position(anchor IN def)=0 THEN RAISE EXCEPTION 'Dragon chat insert anchor missing'; END IF;
 EXECUTE replace(def,anchor,anchor||'
  IF chat_id IS NOT NULL THEN DELETE FROM dragon_chat old WHERE old.group_id=g.id AND NOT EXISTS(SELECT 1 FROM (SELECT id FROM dragon_chat WHERE group_id=g.id ORDER BY created_at DESC,id DESC LIMIT 5) kept WHERE kept.id=old.id); END IF;');
END $$;
DELETE FROM public.dragon_chat old WHERE NOT EXISTS(SELECT 1 FROM (SELECT id FROM public.dragon_chat WHERE group_id=old.group_id ORDER BY created_at DESC,id DESC LIMIT 5) kept WHERE kept.id=old.id);