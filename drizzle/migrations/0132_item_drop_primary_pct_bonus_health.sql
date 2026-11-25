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
  shared_flat := round((shared_base*(1+max_flat*power(random(),3)))::numeric)::int;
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

CREATE OR REPLACE FUNCTION public.player_battle_stats(_uid uuid,OUT dmin integer,OUT dmax integer,OUT hp integer,OUT def integer,OUT crit integer,OUT acrit integer,OUT dodge integer,OUT adodge integer)
RETURNS record LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $function$
WITH base AS (
  SELECT p.id,
    p.damage_min+coalesce(sum(public.enhanced_stat(coalesce((pi.stats->>'damage_min')::int,g.damage_min),pi.enhancement_pct)),0)::int dmin,
    p.damage_max+coalesce(sum(public.enhanced_stat(coalesce((pi.stats->>'damage_max')::int,g.damage_max),pi.enhancement_pct)),0)::int dmax,
    p.hp+coalesce(sum(public.enhanced_stat(coalesce((pi.stats->>'hp')::int,g.hp),pi.enhancement_pct)),0)::int+coalesce(sum(coalesce((pi.stats->>'bonus_health')::int,0)),0)::int hp,
    p.defense+coalesce(sum(public.enhanced_stat(coalesce((pi.stats->>'defense')::int,g.defense),pi.enhancement_pct)),0)::int def,
    p.crit+coalesce(sum(coalesce((pi.stats->>'crit')::int,g.crit)),0)::int crit,
    p.anti_crit+coalesce(sum(coalesce((pi.stats->>'anti_crit')::int,g.anti_crit)),0)::int acrit,
    p.dodge+coalesce(sum(coalesce((pi.stats->>'dodge')::int,g.dodge)),0)::int dodge,
    p.anti_dodge+coalesce(sum(coalesce((pi.stats->>'anti_dodge')::int,g.anti_dodge)),0)::int adodge,
    coalesce(sum(greatest(coalesce((pi.stats->'pct'->>'crit')::int,0),0)),0)::int crit_pct,
    coalesce(sum(greatest(coalesce((pi.stats->'pct'->>'anti_crit')::int,0),0)),0)::int acrit_pct,
    coalesce(sum(greatest(coalesce((pi.stats->'pct'->>'dodge')::int,0),0)),0)::int dodge_pct,
    coalesce(sum(greatest(coalesce((pi.stats->'pct'->>'anti_dodge')::int,0),0)),0)::int adodge_pct
  FROM public.profiles p
  LEFT JOIN public.player_items pi ON pi.user_id=p.id AND pi.equipped
  LEFT JOIN public.game_items g ON g.id=pi.item_id
  WHERE p.id=_uid GROUP BY p.id
),effects AS(
  SELECT coalesce(max(boost_pct) FILTER(WHERE stat='damage'),0) damage,
    coalesce(max(boost_pct) FILTER(WHERE stat='hp'),0) hp,
    coalesce(max(boost_pct) FILTER(WHERE stat='defense'),0) def
  FROM public.player_potion_effects WHERE user_id=_uid AND expires_at>now()
)
SELECT public.enhanced_stat(b.dmin,e.damage),public.enhanced_stat(b.dmax,e.damage),
  public.enhanced_stat(b.hp,e.hp),public.enhanced_stat(b.def,e.def),
  round(b.crit*(1+b.crit_pct/100.0))::int,
  round(b.acrit*(1+b.acrit_pct/100.0))::int,
  round(b.dodge*(1+b.dodge_pct/100.0))::int,
  round(b.adodge*(1+b.adodge_pct/100.0))::int
FROM base b CROSS JOIN effects e
$function$;