CREATE OR REPLACE FUNCTION public.roll_item_stats(_it game_items, _rarity text)
RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE
  primary_keys text[] := ARRAY['damage_min','damage_max','hp','defense'];
  tactical_keys text[] := ARRAY['crit','anti_crit','dodge','anti_dodge'];
  present text[] := '{}';
  kept text[];
  bonus text[] := '{}';
  k text;
  zero_key text;
  base int;
  shop_hp int := coalesce(_it.hp,0);
  shared_base int := 0;
  shared_flat int;
  rolled int;
  bonus_health int := 0;
  keep_count int;
  pct_count int;
  max_pct int := CASE WHEN _rarity='green' THEN 24 ELSE 16 END;
  max_primary numeric := CASE WHEN _rarity='green' THEN 0.10 ELSE 0.05 END;
  min_flat numeric := CASE WHEN _rarity='green' THEN 0.50 ELSE 0.20 END;
  max_flat numeric := CASE WHEN _rarity='green' THEN 0.90 ELSE 0.50 END;
  slot_roll double precision;
  res jsonb := '{}';
  pcts jsonb := '{}';
BEGIN
  FOREACH k IN ARRAY primary_keys LOOP
    base := coalesce((to_jsonb(_it)->>k)::int,0);
    rolled := CASE WHEN base>0 THEN round((base*(1+max_primary*power(random(),3)))::numeric)::int ELSE 0 END;
    res := res || jsonb_build_object(k,rolled);
  END LOOP;

  FOREACH k IN ARRAY tactical_keys LOOP
    base := coalesce((to_jsonb(_it)->>k)::int,0);
    res := res || jsonb_build_object(k,0);
    IF base>0 THEN present := present || k; END IF;
  END LOOP;

  IF shop_hp>0 AND random()<0.20 THEN
    bonus_health := greatest(1,round((shop_hp*max_flat*power(random(),3))::numeric)::int);
  END IF;
  res := res || jsonb_build_object('bonus_health',bonus_health);

  IF bonus_health>0 AND coalesce(array_length(present,1),0)>0 THEN
    zero_key := present[1+floor(random()*array_length(present,1))::int];
    present := array_remove(present,zero_key);
  END IF;

  IF coalesce(array_length(present,1),0)=0 THEN
    RETURN res || jsonb_build_object('pct',pcts);
  END IF;

  slot_roll := random();
  pct_count := least(CASE WHEN slot_roll<0.30 THEN 0 WHEN slot_roll<0.85 THEN 1 ELSE 2 END,array_length(present,1));
  keep_count := CASE
    WHEN pct_count=0 THEN 1+floor(random()*array_length(present,1))::int
    ELSE pct_count+floor(random()*(array_length(present,1)-pct_count+1))::int
  END;
  SELECT array_agg(x) INTO kept FROM (SELECT x FROM unnest(present) x ORDER BY random() LIMIT keep_count) s;

  FOREACH k IN ARRAY present LOOP
    shared_base := greatest(shared_base,coalesce((to_jsonb(_it)->>k)::int,0));
  END LOOP;
  shared_flat := round((shared_base*(1+min_flat+(max_flat-min_flat)*power(random(),3)))::numeric)::int;
  FOREACH k IN ARRAY present LOOP
    IF k=ANY(kept) THEN res := res || jsonb_build_object(k,shared_flat); END IF;
  END LOOP;

  IF pct_count>0 THEN
    SELECT array_agg(x) INTO bonus FROM (SELECT x FROM unnest(kept) x ORDER BY random() LIMIT pct_count) s;
    FOREACH k IN ARRAY bonus LOOP
      pcts := pcts || jsonb_build_object(k,10+floor(power(random(),2)*(max_pct-9))::int);
    END LOOP;
  END IF;
  RETURN res || jsonb_build_object('pct',pcts);
END $function$;