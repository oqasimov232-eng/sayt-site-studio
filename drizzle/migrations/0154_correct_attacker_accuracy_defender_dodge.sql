DO $m$
DECLARE s text;
BEGIN
 s:=pg_get_functiondef('public.mob_battle_hit(uuid,integer,integer)'::regprocedure);
 IF position('s.dodge < m.anti_dodge' in s)=0 OR position('m.dodge < s.adodge' in s)=0 THEN RAISE EXCEPTION 'Expected mob dodge comparisons not found'; END IF;
 s:=replace(s,'s.dodge < m.anti_dodge','s.adodge < m.dodge');
 s:=replace(s,'m.dodge < s.adodge','m.anti_dodge < s.dodge');
 EXECUTE s;
 s:=pg_get_functiondef('public.pvp_resolve(uuid)'::regprocedure);
 IF position($q$coalesce((a.stats->>'dodge')::integer,0)<coalesce((d.stats->>'adodge')::integer,0)$q$ in s)=0 THEN RAISE EXCEPTION 'Expected PvP dodge comparison not found'; END IF;
 s:=replace(s,$q$coalesce((a.stats->>'dodge')::integer,0)<coalesce((d.stats->>'adodge')::integer,0)$q$,$q$coalesce((a.stats->>'adodge')::integer,0)<coalesce((d.stats->>'dodge')::integer,0)$q$);
 EXECUTE s;
END $m$;