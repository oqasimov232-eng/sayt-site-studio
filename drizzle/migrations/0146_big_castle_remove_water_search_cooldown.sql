ALTER TABLE public.player_big_castle ADD COLUMN search_times jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION public.big_castle_tile(_x integer, _y integer)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
 SELECT CASE WHEN _x<1 OR _x>10 OR _y<1 OR _y>12 THEN NULL
 WHEN _x=1 AND _y=1 THEN 'empty'
 ELSE (SELECT CASE WHEN h<27 THEN 'empty' WHEN h<29 THEN '12'
 ELSE coalesce(nullif((ARRAY['1','3','6','7','8','11','16','17','18','20','21'])[(h-29)%11+1], '11'), 'empty') END
 FROM (SELECT abs(hashtext('bc'||_x||':'||_y))%40 AS h) s) END
$$;

DO $migration$
DECLARE definition text; marker text; replacement text;
BEGIN
 SELECT pg_get_functiondef('public.castle_big_action(text)'::regprocedure) INTO definition;
 marker := '  r := random();';
 replacement := $patch$  IF (c.search_times->>(nx||':'||ny))::timestamptz > clock_timestamp() - interval '60 seconds' THEN
   RETURN jsonb_build_object('battle',NULL,'wait_seconds',greatest(1,ceil(extract(epoch FROM (c.search_times->>(nx||':'||ny))::timestamptz + interval '60 seconds' - clock_timestamp()))::int));
  END IF;
  UPDATE public.player_big_castle
   SET search_times=jsonb_set(search_times, ARRAY[nx||':'||ny], to_jsonb(clock_timestamp()))
   WHERE user_id=auth.uid();
  r := random();$patch$;
 IF position(marker IN definition)=0 THEN RAISE EXCEPTION 'Castle search insertion point missing'; END IF;
 definition := overlay(definition placing replacement from position(marker IN definition) for length(marker));
 EXECUTE definition;
END $migration$;