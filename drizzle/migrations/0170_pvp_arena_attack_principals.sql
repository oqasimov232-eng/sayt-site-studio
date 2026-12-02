DO $patch$
DECLARE d text; old text;
BEGIN
 d:=pg_get_functiondef('public.pvp_arena_read()'::regprocedure);
 old:='jsonb_build_object(''id'',b.id,''members'',';
 IF position(old in d)=0 THEN RAISE EXCEPTION 'Arena anchor missing'; END IF;
 EXECUTE replace(d,old,'jsonb_build_object(''id'',b.id,''is_duel'',coalesce(b.is_duel,false),''is_group'',coalesce(b.is_group,false),''size'',(SELECT count(*) FROM public.pvp_members c WHERE c.battle_id=b.id),''attacker'',(SELECT jsonb_build_object(''id'',a.id,''login'',a.login,''side'',a.side,''level'',a.level) FROM public.profiles a WHERE a.id=b.attacker_id),''defender'',(SELECT jsonb_build_object(''id'',f.id,''login'',f.login,''side'',f.side,''level'',f.level) FROM public.profiles f WHERE f.id=b.defender_id),''members'',');
END $patch$;