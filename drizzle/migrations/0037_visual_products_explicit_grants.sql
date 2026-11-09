REVOKE ALL ON public.game_visual_products,public.player_gifts,public.player_avatars FROM anon;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER ON public.player_gifts,public.player_avatars FROM authenticated;
REVOKE DELETE,TRUNCATE,REFERENCES,TRIGGER ON public.game_visual_products FROM authenticated;
GRANT SELECT ON public.player_gifts,public.player_avatars TO authenticated;
GRANT SELECT,INSERT,UPDATE ON public.game_visual_products TO authenticated;
GRANT ALL ON public.game_visual_products,public.player_gifts,public.player_avatars TO service_role;