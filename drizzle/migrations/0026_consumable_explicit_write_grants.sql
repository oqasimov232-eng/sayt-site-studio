REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER ON public.player_consumables,public.player_potion_effects FROM authenticated,anon;
REVOKE ALL ON public.player_consumables,public.player_potion_effects,public.game_consumables FROM anon;
GRANT SELECT ON public.player_consumables,public.player_potion_effects TO authenticated;
GRANT ALL ON public.player_consumables,public.player_potion_effects,public.game_consumables TO service_role;