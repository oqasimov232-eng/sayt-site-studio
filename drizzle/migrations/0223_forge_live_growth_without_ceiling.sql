CREATE OR REPLACE FUNCTION public.enhanced_stat(_base integer,_pct integer,_steps jsonb) RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE current_value numeric:=_base; step text;
BEGIN
 IF _base=0 THEN RETURN 0; END IF;
 IF _steps IS NULL OR jsonb_typeof(_steps)<>'array' OR jsonb_array_length(_steps)=0 THEN RETURN public.enhanced_stat(_base,_pct); END IF;
 FOR step IN SELECT s FROM jsonb_array_elements_text(_steps) t(s) LOOP
  IF step !~ '^[0-9]{1,3}$' THEN RETURN public.enhanced_stat(_base,_pct); END IF;
  current_value:=round(current_value*(100+step::integer)/100);
 END LOOP;
 RETURN current_value::integer;
END $$;
COMMENT ON FUNCTION public.enhanced_stat(integer,integer,jsonb) IS 'Forge steps compound the live stat with no result ceiling; only the summed percent is limited to 120.';

DO $patch$
DECLARE body text; needle text; hits integer;
BEGIN
 body:=pg_get_functiondef('public.forge_item(uuid,uuid)'::regprocedure);
 needle:=E'\n IF public.enhanced_stat(100000,owned.enhancement_pct,owned.enhancement_steps)>=220000 THEN RAISE EXCEPTION ''Əşya artıq maksimum gücə çatıb''; END IF;';
 hits:=(length(body)-length(replace(body,needle,'')))/length(needle);
 IF hits<>1 THEN RAISE EXCEPTION 'Expected one forge_item ceiling check, found %',hits; END IF;
 EXECUTE replace(body,needle,'');

 body:=pg_get_functiondef('public.forge_with_item(uuid,uuid)'::regprocedure);
 needle:=E'\n IF public.enhanced_stat(100000,target.enhancement_pct,target.enhancement_steps)>=220000 THEN RAISE EXCEPTION ''Əşya artıq maksimum gücə çatıb''; END IF;';
 hits:=(length(body)-length(replace(body,needle,'')))/length(needle);
 IF hits<>1 THEN RAISE EXCEPTION 'Expected one forge_with_item ceiling check, found %',hits; END IF;
 EXECUTE replace(body,needle,'');
END $patch$;