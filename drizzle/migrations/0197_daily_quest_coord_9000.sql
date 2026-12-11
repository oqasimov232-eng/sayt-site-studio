DO $migration$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.daily_quest_coord_award(uuid,integer,integer)'::regprocedure) INTO definition;
 IF position('(''coord100'', 100, 800, 0)' IN definition) = 0 THEN RAISE EXCEPTION 'Kordinat mükafat qaydası tapılmadı'; END IF;
 EXECUTE replace(definition, '(''coord100'', 100, 800, 0)', '(''coord100'', 100, 9000, 0)');
 SELECT pg_get_functiondef('public.daily_quests_read()'::regprocedure) INTO definition;
 IF position('(''coord100'', dist >= 100, 800, 0)' IN definition) = 0 THEN RAISE EXCEPTION 'Tapşırıq oxuma mükafat qaydası tapılmadı'; END IF;
 EXECUTE replace(definition, '(''coord100'', dist >= 100, 800, 0)', '(''coord100'', dist >= 100, 9000, 0)');
END $migration$;