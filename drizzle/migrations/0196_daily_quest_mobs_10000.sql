DO $migration$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.daily_quests_read()'::regprocedure) INTO definition;
 IF position('(''mobs300'', kills >= 300, 1500, 0)' IN definition) = 0 THEN
  RAISE EXCEPTION '300 mob mükafat qaydası tapılmadı';
 END IF;
 EXECUTE replace(definition, '(''mobs300'', kills >= 300, 1500, 0)', '(''mobs300'', kills >= 300, 10000, 0)');
END $migration$;