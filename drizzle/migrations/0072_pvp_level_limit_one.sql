DO $$ DECLARE d text; BEGIN
SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='pvp_action';
IF position('abs(p.level-q.level)>2' in d)=0 THEN RAISE EXCEPTION 'level check not found'; END IF;
d:=replace(d,'abs(p.level-q.level)>2','abs(p.level-q.level)>1');
d:=replace(d,'Səviyyə fərqi 2-dən çoxdur','Səviyyə fərqi 1-dən çoxdur');
EXECUTE d; END $$;