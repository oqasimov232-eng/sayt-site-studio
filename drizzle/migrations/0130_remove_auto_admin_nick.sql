DROP TRIGGER IF EXISTS profiles_grant_admin ON public.profiles;
REVOKE EXECUTE ON FUNCTION public.grant_admin_nick() FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION public.grant_admin_nick() IS 'DEPRECATED: auto-admin by nickname removed';