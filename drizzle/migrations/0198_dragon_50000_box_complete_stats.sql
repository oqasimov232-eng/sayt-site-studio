CREATE OR REPLACE FUNCTION public.dragon_roll_50000_item_stats(_it game_items)
RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE
  primary_keys text[] := ARRAY['damage_min','damage_max','hp','defense'];
  tactical_keys text[] := ARRAY['crit','anti_crit','dodge','anti_dodge'];
  present text[] := '{}';
  bonus text[] := '{}';
  k text;
  base int;
  shop_hp int := coalesce(_it.hp,0);
  shared_base int := 0;
  shared_flat int;
  pct_count int;
  pct_min int;
  pct_max int;
  res jsonb := '{}';
  pcts jsonb := '{}';
BEGIN
  FOREACH k IN ARRAY primary_keys LOOP
    base := coalesce((to_jsonb(_it)->>k)::int,0);
    res := res || jsonb_build_object(k,CASE WHEN base>0 THEN round((base*(1.05+0.07*random()))::numeric)::int ELSE 0 END);
  END LOOP;
  FOREACH k IN ARRAY tactical_keys LOOP
    base := coalesce((to_jsonb(_it)->>k)::int,0);
    res := res || jsonb_build_object(k,0);
    IF base>0 THEN
      present := present || k;
      shared_base := greatest(shared_base,base);
    END IF;
  END LOOP;
  IF shop_hp>0 AND random()<0.20 THEN
    res := res || jsonb_build_object('bonus_health',200+floor(random()*301)::int);
  ELSE
    res := res || jsonb_build_object('bonus_health',0);
  END IF;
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
REVOKE ALL ON FUNCTION public.dragon_roll_50000_item_stats(game_items) FROM PUBLIC,anon,authenticated;
DO $patch$
DECLARE def text; anchor text := 'stats:=roll_item_stats(it,''green'');';
BEGIN
  SELECT pg_get_functiondef('public.dragon_action(text,uuid,text,integer,integer,text,uuid,integer)'::regprocedure) INTO def;
  IF position(anchor IN def)=0 THEN RAISE EXCEPTION 'Dragon 50000 box anchor missing'; END IF;
  def := replace(def,anchor,'stats:=CASE WHEN _box=4 THEN public.dragon_roll_50000_item_stats(it) ELSE public.roll_item_stats(it,''green'') END;');
  EXECUTE def;
END $patch$;