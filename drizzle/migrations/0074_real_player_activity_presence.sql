CREATE OR REPLACE FUNCTION public.player_activity_heartbeat(_idle_ms integer DEFAULT 0)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d date := (now() AT TIME ZONE 'Asia/Baku')::date; seen timestamptz;
BEGIN
 IF auth.uid() IS NULL THEN RETURN; END IF;
 IF _idle_ms IS NULL OR _idle_ms < 0 OR _idle_ms >= 600000 THEN RETURN; END IF;
 seen := now() - (_idle_ms * interval '1 millisecond');
 PERFORM public.regen_energy(auth.uid());
 IF EXISTS(SELECT 1 FROM public.player_preferences WHERE user_id=auth.uid() AND NOT show_online) THEN DELETE FROM public.player_presence WHERE user_id=auth.uid(); RETURN; END IF;
 INSERT INTO public.player_presence(user_id,last_seen,today_date,today_seconds) VALUES(auth.uid(),seen,d,0)
 ON CONFLICT(user_id) DO UPDATE SET
 today_seconds = CASE WHEN player_presence.today_date <> d THEN 0
 WHEN seen > player_presence.last_seen AND seen - player_presence.last_seen < interval '2 minutes' THEN player_presence.today_seconds + GREATEST(0, EXTRACT(EPOCH FROM seen - player_presence.last_seen)::int)
 ELSE player_presence.today_seconds END,
 today_date = d, last_seen = GREATEST(player_presence.last_seen, seen);
END $$;
REVOKE ALL ON FUNCTION public.player_activity_heartbeat(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.player_activity_heartbeat(integer) TO authenticated, service_role;