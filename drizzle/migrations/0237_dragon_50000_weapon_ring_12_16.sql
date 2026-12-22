CREATE OR REPLACE FUNCTION public.dragon_roll_50000_damage_16(_it jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE
 res jsonb := public.dragon_roll_50000_item_stats(_it);
 k text;
 base integer;
 factor numeric;
BEGIN
 IF coalesce(_it->>'slot','') IN ('sword','ring') THEN
  factor := (1.12 + 0.04 * random())::numeric;
  FOREACH k IN ARRAY ARRAY['damage_min','damage_max'] LOOP
   base := coalesce((_it->>k)::integer,0);
   res := jsonb_set(res,ARRAY[k],to_jsonb(CASE WHEN base>0 THEN round(base*factor)::integer ELSE 0 END),true);
  END LOOP;
 END IF;
 RETURN res;
END $function$;
REVOKE ALL ON FUNCTION public.dragon_roll_50000_damage_16(jsonb) FROM PUBLIC,anon,authenticated;
DO $patch$
DECLARE
 def text := pg_get_functiondef('public.dragon_action(text,uuid,text,integer,integer,text,uuid,integer)'::regprocedure);
 old_call text := 'public.dragon_roll_50000_item_stats(to_jsonb(it))';
BEGIN
 IF position(old_call IN def)=0 THEN RAISE EXCEPTION 'Dragon strong reward call not found'; END IF;
 EXECUTE replace(def,old_call,'public.dragon_roll_50000_damage_16(to_jsonb(it))');
END $patch$;