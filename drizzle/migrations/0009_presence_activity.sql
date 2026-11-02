ALTER TABLE public.player_presence ADD COLUMN IF NOT EXISTS today_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Baku')::date, ADD COLUMN IF NOT EXISTS today_seconds integer NOT NULL DEFAULT 0;
CREATE OR REPLACE FUNCTION public.player_heartbeat() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d date := (now() AT TIME ZONE 'Asia/Baku')::date;
BEGIN
 IF auth.uid() IS NULL THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM public.player_preferences WHERE user_id=auth.uid() AND NOT show_online) THEN DELETE FROM public.player_presence WHERE user_id=auth.uid(); RETURN; END IF;
 INSERT INTO public.player_presence(user_id,last_seen,today_date,today_seconds) VALUES(auth.uid(),now(),d,0)
 ON CONFLICT(user_id) DO UPDATE SET
  today_seconds = CASE WHEN player_presence.today_date <> d THEN 0
    WHEN now() - player_presence.last_seen < interval '2 minutes' THEN player_presence.today_seconds + GREATEST(0, EXTRACT(EPOCH FROM now() - player_presence.last_seen)::int)
    ELSE player_presence.today_seconds END,
  today_date = d, last_seen = now();
END $$;
CREATE OR REPLACE FUNCTION public.player_offline() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ SELECT 1 WHERE auth.uid() IS NOT NULL; $$;