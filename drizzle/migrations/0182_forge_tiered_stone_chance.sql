CREATE OR REPLACE FUNCTION public.forge_success_chance(_name text, _standard integer, _count integer) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT CASE WHEN lower(trim(_name)) IN ('ag almaz','ağ almaz','sari almaz','sarı almaz','qara almaz') THEN CASE WHEN coalesce(_count,0)<=0 THEN 100 WHEN _count=1 THEN 75 ELSE _standard END ELSE _standard END;
$$;
REVOKE ALL ON FUNCTION public.forge_success_chance(text,integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.forge_success_chance(text,integer,integer) TO authenticated,service_role;
DO $patch$
DECLARE body text;
BEGIN
 body:=pg_get_functiondef('public.forge_item(uuid,uuid)'::regprocedure);
 IF position('success:=random()*100<stone.success_pct;' in body)=0 THEN RAISE EXCEPTION 'Expected forge chance expression missing'; END IF;
 body:=replace(body,'success:=random()*100<stone.success_pct;','success:=random()*100<public.forge_success_chance(stone.name,stone.success_pct,owned.enhancement_count);');
 EXECUTE body;
END $patch$;