DO $patch$
DECLARE f text; old text := '  FOREACH k IN ARRAY tactical_keys LOOP';
BEGIN
 SELECT pg_get_functiondef('public.roll_item_stats(public.game_items,text)'::regprocedure) INTO f;
 IF position(old in f)=0 THEN RAISE EXCEPTION 'Expected roller boundary missing'; END IF;
 f := replace(f,old, E'  IF (res->>''damage_max'')::int > 0 AND (res->>''damage_min'')::int >= (res->>''damage_max'')::int THEN\n    res := jsonb_set(res,''{damage_min}'',to_jsonb((res->>''damage_max'')::int - 1));\n  END IF;\n' || old);
 EXECUTE f;
END $patch$;