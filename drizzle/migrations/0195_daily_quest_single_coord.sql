DO $migration$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.daily_quest_coord_award(uuid,integer,integer)'::regprocedure) INTO definition;
 IF position('dist := abs(_cur - st);' IN definition) = 0 THEN RAISE EXCEPTION 'Kordinat mükafat qaydası tapılmadı'; END IF;
 EXECUTE replace(definition, 'dist := abs(_cur - st);', 'dist := greatest(_cur - st, 0);');
 SELECT pg_get_functiondef('public.daily_quests_read()'::regprocedure) INTO definition;
 IF position('dist := abs(cur - st);' IN definition) = 0 THEN RAISE EXCEPTION 'Tapşırıq oxuma qaydası tapılmadı'; END IF;
 EXECUTE replace(definition, 'dist := abs(cur - st);', 'dist := greatest(cur - st, 0);');
END $migration$;