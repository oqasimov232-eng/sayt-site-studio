REVOKE ALL ON public.duel_requests FROM anon, authenticated;
GRANT SELECT ON public.duel_requests TO authenticated;
GRANT ALL ON public.duel_requests TO service_role;