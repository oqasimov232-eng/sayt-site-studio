DO $patch$
DECLARE d text; old text;
BEGIN
 d:=pg_get_functiondef('public.pvp_resolve(uuid)'::regprocedure);
 old:=$q$deadline=now()+CASE WHEN b.is_duel THEN interval '69 seconds' ELSE interval '120 seconds' END$q$;
 IF position(old in d)>0 THEN
  d:=replace(d,old,$q$deadline=now()+interval '60 seconds'$q$);
 ELSIF position($q$deadline=now()+interval '120 seconds'$q$ in d)>0 THEN
  d:=replace(d,$q$deadline=now()+interval '120 seconds'$q$,$q$deadline=now()+interval '60 seconds'$q$);
 ELSE
  RAISE EXCEPTION 'pvp_resolve round deadline anchor missing';
 END IF;
 EXECUTE d;
END $patch$;