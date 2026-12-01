ALTER TABLE public.player_castles DROP CONSTRAINT player_castles_coordinate_check;
ALTER TABLE public.player_castles ADD CONSTRAINT player_castles_coordinate_check CHECK (coordinate >= 1);
DO $migration$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.castle_light_action(text)'::regprocedure) INTO definition;
 IF position('(_action=''forward'' AND c.coordinate=900) OR (_action=''back'' AND c.coordinate=1)' IN definition)=0 THEN
  RAISE EXCEPTION 'Qala sərhəd qaydası tapılmadı';
 END IF;
 definition:=replace(definition,'(_action=''forward'' AND c.coordinate=900) OR (_action=''back'' AND c.coordinate=1)','(_action=''back'' AND c.coordinate=1)');
 EXECUTE definition;
END $migration$;