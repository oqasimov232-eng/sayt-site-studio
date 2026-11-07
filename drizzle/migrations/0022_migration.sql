-- Numeric-only item IDs for owned items
CREATE SEQUENCE IF NOT EXISTS public.player_items_no_seq;
ALTER TABLE public.player_items ADD COLUMN item_no bigint;
UPDATE public.player_items SET item_no = nextval('public.player_items_no_seq') WHERE item_no IS NULL;
ALTER TABLE public.player_items ALTER COLUMN item_no SET DEFAULT nextval('public.player_items_no_seq');
GRANT USAGE ON SEQUENCE public.player_items_no_seq TO authenticated;

-- Per-mob image scale set from the admin panel
ALTER TABLE public.game_mobs ADD COLUMN image_scale numeric NOT NULL DEFAULT 100;

-- roll_item_stats now records the rolled percent per tactical param under stats.pct
CREATE OR REPLACE FUNCTION public.roll_item_stats(_it game_items, _rarity text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE keys text[] := ARRAY['crit','anti_crit','dodge','anti_dodge']; present text[] := '{}'; k text; base int;
  keep int; kept text[]; bonus text[]; res jsonb := '{}'; pcts jsonb := '{}'; pct numeric; maxb int := CASE WHEN _rarity='green' THEN 24 ELSE 10 END;
BEGIN
  FOREACH k IN ARRAY keys LOOP
    base := (to_jsonb(_it)->>k)::int;
    IF base > 0 THEN present := present || k; ELSE res := res || jsonb_build_object(k, 0); END IF;
  END LOOP;
  IF coalesce(array_length(present,1),0) = 0 THEN RETURN res; END IF;
  keep := 1 + floor(random()*array_length(present,1))::int;
  SELECT array_agg(x) INTO kept FROM (SELECT x FROM unnest(present) x ORDER BY random() LIMIT keep) s;
  SELECT array_agg(x) INTO bonus FROM (SELECT x FROM unnest(kept) x ORDER BY random() LIMIT (floor(random()*3))::int) s;
  FOREACH k IN ARRAY present LOOP
    base := (to_jsonb(_it)->>k)::int;
    IF NOT (k = ANY(kept)) THEN res := res || jsonb_build_object(k, 0);
    ELSIF bonus IS NOT NULL AND k = ANY(bonus) THEN pct := 5 + random()*(maxb-5); res := res || jsonb_build_object(k, round(base*(1+pct/100))::int); pcts := pcts || jsonb_build_object(k, round(pct)::int);
    ELSE pct := -10 + random()*20; res := res || jsonb_build_object(k, greatest(round(base*(1+pct/100))::int, 1)); pcts := pcts || jsonb_build_object(k, round(pct)::int);
    END IF;
  END LOOP;
  RETURN res || jsonb_build_object('pct', pcts);
END
$function$;