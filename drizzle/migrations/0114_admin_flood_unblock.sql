CREATE OR REPLACE FUNCTION public.admin_flood_unblock(_player uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'İcazə yoxdur'; END IF;
 UPDATE public.player_flood_blocks SET blocked_until=NULL, strikes=0 WHERE user_id=_player;
 UPDATE public.flood_violations SET blocked_until=now() WHERE user_id=_player AND blocked_until>now();
END $$;
REVOKE ALL ON FUNCTION public.admin_flood_unblock(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_flood_unblock(uuid) TO authenticated;