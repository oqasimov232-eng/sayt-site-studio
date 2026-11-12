DO $migration$
DECLARE definition text;
BEGIN
 definition:=pg_get_functiondef('public.pvp_action(text,uuid,uuid,uuid,integer,integer,integer)'::regprocedure);
 definition:=replace(definition, '  IF q.side=''neytral'' OR p.side=''neytral'' THEN', '  IF abs(p.level-q.level)>2 THEN RAISE EXCEPTION ''Səviyyə fərqi 2-dən çoxdur. Bu oyunçuya hücum edə bilməzsiniz''; END IF;
  IF q.side=''neytral'' OR p.side=''neytral'' THEN');
 EXECUTE definition;
END $migration$;
CREATE OR REPLACE FUNCTION public.shield_status(_target uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE u timestamptz; mob jsonb; duel jsonb; bid uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 SELECT shield_until INTO u FROM public.profiles WHERE id=_target;
 SELECT jsonb_build_object('id',mb.id,'name',gm.name,'level',gm.level,'hp',mb.mob_hp,'max_hp',mb.mob_max) INTO mob FROM public.mob_battles mb JOIN public.game_mobs gm ON gm.id=mb.mob_id WHERE mb.user_id=_target AND mb.status='active' ORDER BY mb.created_at DESC LIMIT 1;
 bid:=public.pvp_current(_target);
 IF bid IS NOT NULL THEN
  SELECT jsonb_build_object('id',bid,'opponents',coalesce(jsonb_agg(jsonb_build_object('id',pr.id,'login',pr.login,'level',pr.level,'side',pr.side)),'[]')) INTO duel FROM public.pvp_members other JOIN public.profiles pr ON pr.id=other.user_id WHERE other.battle_id=bid AND other.team<>(SELECT own.team FROM public.pvp_members own WHERE own.battle_id=bid AND own.user_id=_target);
 END IF;
 RETURN jsonb_build_object('until',u,'server_now',now(),'mob',mob,'duel',duel);
END $$;
REVOKE ALL ON FUNCTION public.shield_status(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.shield_status(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.pvp_arena_read() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',b.id,'members',(SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',pm.user_id,'team',pm.team,'hp',pm.hp,'max_hp',pm.max_hp,'login',pr.login,'side',pr.side,'level',pr.level) ORDER BY pm.team,pm.user_id),'[]') FROM public.pvp_members pm JOIN public.profiles pr ON pr.id=pm.user_id WHERE pm.battle_id=b.id)) ORDER BY b.created_at DESC),'[]') INTO result FROM public.pvp_battles b WHERE b.status='active';
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.pvp_arena_read() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pvp_arena_read() TO authenticated;