-- An automatic replacement after a death inherits the team's last manual Go time instead of restarting the 60-second switch cooldown.
DO $migration$
DECLARE d text; n text;
BEGIN
 d:=pg_get_functiondef('public.pvp_resolve(uuid)'::regprocedure);
 n:=replace(d,'SET fighting=true,switched_at=now() WHERE battle_id=_battle AND user_id=a.user_id;','SET fighting=true,switched_at=(SELECT max(prev.switched_at) FROM public.pvp_members prev WHERE prev.battle_id=_battle AND prev.team=a.team AND prev.user_id<>a.user_id) WHERE battle_id=_battle AND user_id=a.user_id;');
 IF n=d THEN RAISE EXCEPTION 'pvp_resolve automatic replacement not found'; END IF;
 EXECUTE n;
END $migration$;