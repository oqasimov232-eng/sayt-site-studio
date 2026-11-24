DO $m$ DECLARE s text; BEGIN
 s:=pg_get_functiondef('public.pvp_resolve(uuid)'::regprocedure);
 IF position($q$(a.stats->>'dodge')::integer<(d.stats->>'dodge')::integer$q$ in s)=0 THEN RAISE EXCEPTION 'dodge line not found'; END IF;
 s:=replace(s,$q$(a.stats->>'dodge')::integer<(d.stats->>'dodge')::integer$q$,$q$coalesce((a.stats->>'dodge')::integer,0)<coalesce((d.stats->>'adodge')::integer,0)$q$);
 EXECUTE s;
END $m$;