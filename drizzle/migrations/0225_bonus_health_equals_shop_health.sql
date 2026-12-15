CREATE OR REPLACE FUNCTION public.roll_item_stats(_it game_items, _rarity text)
RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE
  primary_keys text[] := ARRAY['damage_min','damage_max','hp','defense'];
  tactical_keys text[] := ARRAY['crit','anti_crit','dodge','anti_dodge'];
  present text[] := '{}';
  kept text[];
  bonus text[] := '{}';
  k text;
  base int;
  shop_hp int := coalesce(_it.hp,0);
  shared_base int := 0;
  shared_flat int;
  rolled int;
  keep_count int;
  pct_count int;
  max_pct int := CASE WHEN _rarity='green' THEN 24 ELSE 16 END;
  max_primary numeric := CASE WHEN _rarity='green' THEN 0.10 ELSE 0.05 END;
  min_flat numeric := CASE WHEN _rarity='green' THEN 0.60 ELSE 0.10 END;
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
  IF (res->>'damage_max')::int > 0 AND (res->>'damage_min')::int >= (res->>'damage_max')::int THEN
    res := jsonb_set(res,'{damage_min}',to_jsonb((res->>'damage_max')::int - 1));
  END IF;
  FOREACH k IN ARRAY tactical_keys LOOP
    base := coalesce((to_jsonb(_it)->>k)::int,0);
    res := res || jsonb_build_object(k,0);
    IF base>0 THEN present := present || k; END IF;
  END LOOP;
  res := res || jsonb_build_object('bonus_health',shop_hp);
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

CREATE OR REPLACE FUNCTION public.dragon_roll_50000_item_stats(_it jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE
  primary_keys text[] := ARRAY['damage_min','damage_max','hp','defense'];
  tactical_keys text[] := ARRAY['crit','anti_crit','dodge','anti_dodge'];
  present text[] := '{}';
  bonus text[] := '{}';
  k text;
  base int;
  shop_hp int := coalesce((_it->>'hp')::int,0);
  shared_base int := 0;
  shared_flat int;
  pct_count int;
  pct_min int;
  pct_max int;
  res jsonb := '{}';
  pcts jsonb := '{}';
BEGIN
  FOREACH k IN ARRAY primary_keys LOOP
    base := coalesce((_it->>k)::int,0);
    res := res || jsonb_build_object(k,CASE WHEN base>0 THEN round((base*(1.05+0.07*random()))::numeric)::int ELSE 0 END);
  END LOOP;
  FOREACH k IN ARRAY tactical_keys LOOP
    base := coalesce((_it->>k)::int,0);
    res := res || jsonb_build_object(k,0);
    IF base>0 THEN
      present := present || k;
      shared_base := greatest(shared_base,base);
    END IF;
  END LOOP;
  res := res || jsonb_build_object('bonus_health',shop_hp);
  IF coalesce(array_length(present,1),0)>0 THEN
    shared_flat := round((shared_base*(1.60+0.30*power(random(),3)))::numeric)::int;
    FOREACH k IN ARRAY present LOOP
      res := res || jsonb_build_object(k,shared_flat);
    END LOOP;
    pct_count := least(CASE WHEN random()<0.70 THEN 1 ELSE 2 END,array_length(present,1));
    pct_min := CASE WHEN pct_count=1 THEN 14 ELSE 16 END;
    pct_max := CASE WHEN pct_count=1 THEN 20 ELSE 24 END;
    SELECT array_agg(x) INTO bonus FROM (SELECT x FROM unnest(present) x ORDER BY random() LIMIT pct_count) s;
    FOREACH k IN ARRAY bonus LOOP
      pcts := pcts || jsonb_build_object(k,pct_min+floor(random()*(pct_max-pct_min+1))::int);
    END LOOP;
  END IF;
  RETURN res || jsonb_build_object('pct',pcts);
END $function$;
REVOKE ALL ON FUNCTION public.dragon_roll_50000_item_stats(jsonb) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.player_items_shop_bonus_health()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE shop_hp integer;
BEGIN
  SELECT hp INTO shop_hp FROM public.game_items WHERE id=NEW.item_id;
  NEW.stats:=jsonb_set(coalesce(NEW.stats,'{}'::jsonb),'{bonus_health}',to_jsonb(coalesce(shop_hp,0)),true);
  RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION public.player_items_shop_bonus_health() FROM PUBLIC,anon,authenticated;

CREATE TRIGGER player_items_shop_bonus_health
BEFORE INSERT OR UPDATE OF item_id,stats ON public.player_items
FOR EACH ROW EXECUTE FUNCTION public.player_items_shop_bonus_health();

DO $backfill$
BEGIN
  PERFORM set_config('app.auction','1',true);
  UPDATE public.player_items pi
  SET stats=jsonb_set(coalesce(pi.stats,'{}'::jsonb),'{bonus_health}',to_jsonb(coalesce(gi.hp,0)),true)
  FROM public.game_items gi
  WHERE gi.id=pi.item_id
    AND pi.stats IS DISTINCT FROM jsonb_set(coalesce(pi.stats,'{}'::jsonb),'{bonus_health}',to_jsonb(coalesce(gi.hp,0)),true);
END $backfill$;