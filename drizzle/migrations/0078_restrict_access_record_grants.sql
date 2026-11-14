REVOKE ALL ON public.player_access_records FROM anon, authenticated;
GRANT SELECT ON public.player_access_records TO authenticated;
GRANT ALL ON public.player_access_records TO service_role;