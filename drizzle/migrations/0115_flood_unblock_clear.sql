CREATE OR REPLACE FUNCTION public.admin_flood_unblock(_player uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'İcazə yoxdur'; END IF;
 DELETE FROM public.player_flood_blocks WHERE user_id=_player;
 DELETE FROM public.flood_violations WHERE user_id=_player;
END $$;
