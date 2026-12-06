CREATE OR REPLACE FUNCTION public.forge_success_chance(_name text, _standard integer, _count integer) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT CASE WHEN lower(trim(_name)) IN ('ag almaz','ağ almaz','sari almaz','sarı almaz','qara almaz') AND coalesce(_count,0)<=1 THEN 100 ELSE _standard END;
$$;
REVOKE ALL ON FUNCTION public.forge_success_chance(text,integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.forge_success_chance(text,integer,integer) TO authenticated,service_role;