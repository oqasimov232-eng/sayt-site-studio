DO $m$ DECLARE s text; BEGIN
 s:=pg_get_functiondef('public.mob_battle_hit(uuid,integer,integer)'::regprocedure);
 IF position('s.dodge < m.dodge' in s)=0 OR position('m.dodge < s.dodge' in s)=0 THEN RAISE EXCEPTION 'dodge lines not found'; END IF;
 s:=replace(s,'s.dodge < m.dodge','s.dodge < m.anti_dodge');
 s:=replace(s,'m.dodge < s.dodge','m.dodge < s.adodge');
 EXECUTE s;
END $m$;