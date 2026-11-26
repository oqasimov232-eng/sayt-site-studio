DO $m$
DECLARE r record; d text;
BEGIN
 FOR r IN SELECT p.oid FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace WHERE s.nspname='public' AND p.prokind='f' AND p.prolang<>(SELECT oid FROM pg_language WHERE lanname='internal') AND p.prosrc LIKE '%fighting=true,switched_at=now(),attack=NULL,defend=NULL WHERE battle_id=b.id AND user_id=_target;%' LOOP
  d:=pg_get_functiondef(r.oid);
  EXECUTE replace(d,'fighting=true,switched_at=now(),attack=NULL,defend=NULL WHERE battle_id=b.id AND user_id=_target;','fighting=true,switched_at=now(),attack=NULL,defend=NULL WHERE battle_id=b.id AND user_id=_target; UPDATE public.pvp_battles SET deadline=greatest(deadline,now()+interval ''60 seconds'') WHERE id=b.id;');
 END LOOP;
END $m$;