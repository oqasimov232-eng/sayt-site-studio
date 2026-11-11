REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.communication_bans FROM authenticated;
REVOKE ALL ON public.communication_bans FROM anon;
GRANT SELECT ON public.communication_bans TO authenticated;
GRANT ALL ON public.communication_bans TO service_role;