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
  min_primary numeric := CASE WHEN _rarity='green' THEN 0.40 ELSE 0.10 END;
  max_primary numeric := CASE WHEN _rarity='green' THEN 0.75 ELSE 0.35 END;
  min_flat numeric := CASE WHEN _rarity='green' THEN 0.60 ELSE 0.10 END;
  max_flat numeric := CASE WHEN _rarity='green' THEN 0.90 ELSE 0.50 END;
  slot_roll double precision;
  res jsonb := '{}';
  pcts jsonb := '{}';
BEGIN
  FOREACH k IN ARRAY primary_keys LOOP
    base := coalesce((to_jsonb(_it)->>k)::int,0);
    rolled := CASE WHEN base>0 THEN round((base*(1+min_primary+(max_primary-min_primary)*power(random(),3)))::numeric)::int ELSE 0 END;
    res := res || jsonb_build_object(k,rolled);
  END LOOP;
  IF (res->>'damage_max')::int > 0 AND (res->>'damage_min')::int >= (res->>'damage_max')::int THEN
    res := jsonb_set(res,'{damage_min}',to_jsonb((res->>'damage_max')::int - 1));
  END IF;
  FOREACH k IN ARRAY tactical_keys LOOP
    base := coalesce((to_jsonb(_it)->>k)::int,0);
    res := res || jsonb_build_object(k,0);
    IF base>0 THEN present := present || k; END IF;
  END LOOP;
  IF shop_hp>0 AND random()<0.20 THEN
    bonus_health := greatest(1,round((shop_hp*(min_primary+(max_primary-min_primary)*power(random(),3)))::numeric)::int);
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

DO $calibrate$
DECLARE
  owned record;
  stat_name text;
  primary_names text[] := ARRAY['damage_min','damage_max','hp','defense'];
  rolled_stats jsonb;
  rebuilt_steps jsonb;
  template_base integer;
  old_value integer;
  new_value integer;
  old_max numeric;
  new_min numeric;
  new_max numeric;
  quality numeric;
BEGIN
  PERFORM set_config('app.auction','1',true);
  FOR owned IN
    SELECT pi.id,pi.rarity,pi.stats,pi.enhancement_pct,pi.enhancement_count,pi.enhancement_steps,to_jsonb(gi) AS template_json
    FROM public.player_items pi
    JOIN public.game_items gi ON gi.id=pi.item_id
    WHERE pi.rarity IN ('blue','green')
  LOOP
    rolled_stats:=coalesce(owned.stats,'{}'::jsonb);
    old_max:=CASE owned.rarity WHEN 'green' THEN 0.10 ELSE 0.05 END;
    new_min:=CASE owned.rarity WHEN 'green' THEN 0.40 ELSE 0.10 END;
    new_max:=CASE owned.rarity WHEN 'green' THEN 0.75 ELSE 0.35 END;
    FOREACH stat_name IN ARRAY primary_names LOOP
      template_base:=coalesce((owned.template_json->>stat_name)::integer,0);
      old_value:=coalesce((rolled_stats->>stat_name)::integer,0);
      IF template_base>0 AND old_value>0 THEN
        quality:=least(1,greatest(0,((old_value::numeric/template_base)-1)/old_max));
        new_value:=round(template_base*(1+new_min+(new_max-new_min)*quality));
        rolled_stats:=jsonb_set(rolled_stats,ARRAY[stat_name],to_jsonb(new_value),true);
      END IF;
    END LOOP;
    IF coalesce((rolled_stats->>'damage_max')::integer,0)>0 AND coalesce((rolled_stats->>'damage_min')::integer,0)>=coalesce((rolled_stats->>'damage_max')::integer,0) THEN
      rolled_stats:=jsonb_set(rolled_stats,'{damage_min}',to_jsonb((rolled_stats->>'damage_max')::integer-1));
    END IF;
    template_base:=coalesce((owned.template_json->>'hp')::integer,0);
    old_value:=coalesce((rolled_stats->>'bonus_health')::integer,0);
    IF template_base>0 AND old_value>0 THEN
      old_max:=CASE owned.rarity WHEN 'green' THEN 0.90 ELSE 0.50 END;
      quality:=least(1,greatest(0,(old_value::numeric/template_base)/old_max));
      new_value:=greatest(1,round(template_base*(new_min+(new_max-new_min)*quality)));
      rolled_stats:=jsonb_set(rolled_stats,'{bonus_health}',to_jsonb(new_value),true);
    END IF;
    rebuilt_steps:=owned.enhancement_steps;
    IF owned.enhancement_pct>0 AND owned.enhancement_count>0 AND coalesce(jsonb_array_length(owned.enhancement_steps),0)<=1 THEN
      SELECT jsonb_agg((owned.enhancement_pct/owned.enhancement_count)+CASE WHEN n<=owned.enhancement_pct%owned.enhancement_count THEN 1 ELSE 0 END ORDER BY n)
      INTO rebuilt_steps FROM generate_series(1,owned.enhancement_count) n;
    END IF;
    UPDATE public.player_items SET stats=rolled_stats,enhancement_steps=coalesce(rebuilt_steps,'[]'::jsonb) WHERE id=owned.id;
  END LOOP;
END $calibrate$;