CREATE FUNCTION public.dragon_green_stone_wins(_roll double precision) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT _roll >= 0 AND _roll < 0.03 $$;
REVOKE ALL ON FUNCTION public.dragon_green_stone_wins(double precision) FROM PUBLIC,anon,authenticated;
DO $patch$
DECLARE def text; old_sql text := $old$SELECT * INTO choice FROM (
   SELECT id,'item'::text AS kind FROM game_items WHERE level=lvl AND _box<>5
   UNION ALL SELECT id,kind FROM game_consumables WHERE _box=5 AND ((kind='potion' AND boost_pct=40 AND potion_stat NOT IN ('heal','exp')) OR (kind='stone' AND boost_pct=10 AND (name ILIKE '%qara%' OR name ILIKE '%yaşıl%')))
  ) s ORDER BY random() LIMIT 1;$old$;
new_sql text := $new$IF _box=5 THEN
   IF public.dragon_green_stone_wins(random()) THEN
    SELECT id,kind INTO choice FROM game_consumables WHERE kind='stone' AND boost_pct=10 AND name ILIKE '%yaşıl%' ORDER BY random() LIMIT 1;
   ELSE
    SELECT id,kind INTO choice FROM game_consumables WHERE (kind='potion' AND boost_pct=40 AND potion_stat NOT IN ('heal','exp')) OR (kind='stone' AND boost_pct=10 AND name ILIKE '%qara%' AND name NOT ILIKE '%yaşıl%') ORDER BY random() LIMIT 1;
   END IF;
  ELSE
   SELECT id,'item'::text AS kind INTO choice FROM game_items WHERE level=lvl ORDER BY random() LIMIT 1;
  END IF;$new$;
BEGIN
 SELECT pg_get_functiondef('public.dragon_action(text,uuid,text,integer,integer,text,uuid,integer)'::regprocedure) INTO def;
 IF position(old_sql IN def)=0 THEN RAISE EXCEPTION 'Dragon reward selection anchor missing'; END IF;
 EXECUTE replace(def,old_sql,new_sql);
END $patch$;