ALTER TABLE public.pvp_members ADD COLUMN IF NOT EXISTS dead_hp integer;
DO $m$
DECLARE r record;
BEGIN
 FOR r IN SELECT p.oid,p.proname FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace WHERE s.nspname='public' AND p.prokind='f' AND p.proname IN ('pvp_resolve','pvp_read') LOOP
  EXECUTE replace(replace(pg_get_functiondef(r.oid),'SET hp=0 WHERE battle_id=_battle AND user_id=a.user_id','SET dead_hp=hp,hp=0 WHERE battle_id=_battle AND user_id=a.user_id'),'''hp'',x.hp,''max_hp''','''hp'',x.hp,''dead_hp'',x.dead_hp,''max_hp''');
 END LOOP;
END $m$;