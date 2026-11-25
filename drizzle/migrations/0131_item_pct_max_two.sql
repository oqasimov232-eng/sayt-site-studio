CREATE OR REPLACE FUNCTION public.roll_item_stats(_it game_items, _rarity text)
 RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'public' AS $function$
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
  SELECT array_agg(x) INTO bonus FROM (SELECT x FROM unnest(kept) x ORDER BY random() LIMIT (1 + floor(random()*2))::int) s;
  FOREACH k IN ARRAY present LOOP
    base := (to_jsonb(_it)->>k)::int;
    IF NOT (k = ANY(kept)) THEN res := res || jsonb_build_object(k, 0);
    ELSIF bonus IS NOT NULL AND k = ANY(bonus) THEN pct := 5 + random()*(maxb-5); res := res || jsonb_build_object(k, round(base*(1+pct/100))::int); pcts := pcts || jsonb_build_object(k, round(pct)::int);
    ELSE res := res || jsonb_build_object(k, base);
    END IF;
  END LOOP;
  RETURN res || jsonb_build_object('pct', pcts);
END $function$;