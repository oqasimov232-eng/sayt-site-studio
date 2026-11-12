DO $$ DECLARE f text; BEGIN
SELECT pg_get_functiondef('public.dragon_action(text,uuid,text,integer,integer,text,uuid,integer)'::regprocedure) INTO f;
f:=regexp_replace(f,'low_stat:=CASE _box.*?stats:=stats\|\|jsonb_build_object\(''pct'',pcts\);','stats:=roll_item_stats(it,''green'');','s');
IF position('roll_item_stats' in f)=0 THEN RAISE EXCEPTION 'replace failed'; END IF;
EXECUTE f; END $$;