CREATE TABLE public.player_items_damage_backup_20261221 AS
SELECT pi.id, pi.stats, now() AS saved_at
FROM public.player_items pi JOIN public.game_items gi ON gi.id=pi.item_id
WHERE gi.slot IN ('sword','ring') AND pi.rarity IN ('blue','green') AND pi.stats IS NOT NULL;
ALTER TABLE public.player_items_damage_backup_20261221 ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.player_items_damage_backup_20261221 IS 'Silah/üzük zərbəsinin 16% şkalasına keçidindən əvvəlki stats ehtiyat nüsxəsi';

CREATE OR REPLACE FUNCTION public.roll_item_stats(_it game_items, _rarity text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
  is_weapon boolean := coalesce(to_jsonb(_it)->>'slot','') IN ('sword','ring');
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
    IF base>0 AND is_weapon AND k IN ('damage_min','damage_max') THEN
      rolled := round((base*(1+CASE WHEN _rarity='green' THEN 0.08 ELSE 0 END+0.08*power(random(),3)))::numeric)::int;
    ELSE
      rolled := CASE WHEN base>0 THEN round((base*(1+max_primary*power(random(),3)))::numeric)::int ELSE 0 END;
    END IF;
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

DO $rescale$
DECLARE
  owned record;
  k text;
  s jsonb;
  old_base int;
  new_base int;
  cur int;
  r numeric;
  old_max numeric;
  new_max numeric;
  pct numeric;
BEGIN
  PERFORM set_config('app.auction','1',true);
  FOR owned IN
    SELECT pi.id,pi.rarity,pi.stats,pi.created_at,gi.id AS gid,gi.damage_min,gi.damage_max
    FROM public.player_items pi JOIN public.game_items gi ON gi.id=pi.item_id
    WHERE gi.slot IN ('sword','ring') AND pi.rarity IN ('blue','green') AND pi.stats IS NOT NULL
  LOOP
    s := owned.stats;
    old_max := CASE owned.rarity WHEN 'green' THEN 0.10 ELSE 0.05 END;
    new_max := CASE owned.rarity WHEN 'green' THEN 0.16 ELSE 0.08 END;
    FOREACH k IN ARRAY ARRAY['damage_min','damage_max'] LOOP
      new_base := coalesce(CASE k WHEN 'damage_min' THEN owned.damage_min ELSE owned.damage_max END,0);
      cur := coalesce((s->>k)::int,0);
      IF new_base>0 AND cur>0 THEN
        -- 12 lvl Sümük Qılınc: maksimum zərbə 21 dekabr 17:28 UTC-dən əvvəl 1672 bazasından düşüb
        old_base := CASE WHEN k='damage_max' AND owned.gid='9fb1941f-d295-4740-9fba-7a2da9677c14'::uuid
          AND owned.created_at < '2026-12-21 17:28:00+00'::timestamptz THEN 1672 ELSE new_base END;
        r := greatest(0, cur::numeric/old_base - 1);
        pct := CASE WHEN r>old_max THEN new_max+(r-old_max) ELSE new_max*r/old_max END;
        IF owned.rarity='green' THEN pct := greatest(pct,0.08); END IF;
        s := jsonb_set(s,ARRAY[k],to_jsonb(greatest(cur,round(new_base*(1+pct))::int)),true);
      END IF;
    END LOOP;
    IF coalesce((s->>'damage_max')::int,0)>0 AND coalesce((s->>'damage_min')::int,0)>=(s->>'damage_max')::int THEN
      s := jsonb_set(s,'{damage_min}',to_jsonb((s->>'damage_max')::int-1));
    END IF;
    IF s IS DISTINCT FROM owned.stats THEN
      UPDATE public.player_items SET stats=s WHERE id=owned.id;
    END IF;
  END LOOP;
END $rescale$;