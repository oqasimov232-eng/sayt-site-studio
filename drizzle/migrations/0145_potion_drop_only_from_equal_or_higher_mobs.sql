DO $mig$ DECLARE d text := pg_get_functiondef('public.mob_battle_hit(uuid,integer,integer)'::regprocedure); BEGIN
IF position('IF random() < 0.02 THEN' IN d) = 0 THEN RAISE EXCEPTION 'potion drop snippet not found'; END IF;
d := replace(d, 'IF random() < 0.02 THEN', 'IF m.level >= plvl AND random() < 0.02 THEN');
EXECUTE d; END $mig$;