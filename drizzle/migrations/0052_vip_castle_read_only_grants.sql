REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.vip_castle_runs FROM authenticated;
REVOKE ALL ON public.vip_castle_runs FROM anon;
GRANT SELECT ON public.vip_castle_runs TO authenticated;
GRANT ALL ON public.vip_castle_runs TO service_role;