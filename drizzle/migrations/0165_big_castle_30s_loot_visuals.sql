ALTER TABLE public.player_big_castle ADD COLUMN loot_visual jsonb;
COMMENT ON COLUMN public.player_big_castle.loot_visual IS 'Presentation-only snapshot of the last found chest or key; no inventory or rewards.';
DO $migration$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.castle_big_action(text)'::regprocedure) INTO definition;
 IF position('interval ''60 seconds''' IN definition)=0 OR position('c.message := NULL;' IN definition)=0 OR position('k := 1+floor(random()*5)::int;' IN definition)=0 THEN RAISE EXCEPTION 'Castle visual/cooldown patch markers missing'; END IF;
 definition := replace(definition, 'interval ''60 seconds''', 'interval ''30 seconds''');
 definition := replace(definition, 'c.message := NULL;', 'c.message := NULL; c.loot_visual := NULL;');
 definition := replace(definition, 'c.chest := 1+floor(random()*5)::int;', 'c.chest := 1+floor(random()*5)::int; c.loot_visual := jsonb_build_object(''kind'',''chest'',''number'',c.chest);');
 definition := replace(definition, 'k := 1+floor(random()*5)::int;', 'k := 1+floor(random()*5)::int; c.loot_visual := jsonb_build_object(''kind'',''key'',''number'',k);');
 definition := replace(definition, 'message=c.message WHERE user_id=auth.uid()', 'message=c.message,loot_visual=c.loot_visual WHERE user_id=auth.uid()');
 EXECUTE definition;
END $migration$;