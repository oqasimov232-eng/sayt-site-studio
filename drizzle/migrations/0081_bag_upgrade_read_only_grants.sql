REVOKE ALL ON TABLE public.player_bag_upgrades FROM anon,authenticated;
GRANT SELECT ON TABLE public.player_bag_upgrades TO authenticated;
GRANT ALL ON TABLE public.player_bag_upgrades TO service_role;