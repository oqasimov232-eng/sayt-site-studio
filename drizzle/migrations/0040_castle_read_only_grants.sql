REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.player_castles FROM authenticated, anon;
REVOKE SELECT ON public.player_castles FROM anon;
GRANT SELECT ON public.player_castles TO authenticated;
GRANT ALL ON public.player_castles TO service_role;