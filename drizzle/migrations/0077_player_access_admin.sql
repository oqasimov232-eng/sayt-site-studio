CREATE TABLE public.player_access_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 fingerprint text NOT NULL,
 ip inet,
 device_id uuid,
 device text NOT NULL,
 first_seen timestamptz NOT NULL DEFAULT now(),
 last_seen timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id, fingerprint)
);
GRANT SELECT ON public.player_access_records TO authenticated;
GRANT ALL ON public.player_access_records TO service_role;
ALTER TABLE public.player_access_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY admin_access_read ON public.player_access_records FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE INDEX player_access_ip_idx ON public.player_access_records(ip, last_seen DESC);
CREATE INDEX player_access_device_idx ON public.player_access_records(device_id, last_seen DESC);
CREATE INDEX player_access_last_idx ON public.player_access_records(last_seen);
CREATE OR REPLACE FUNCTION public.record_player_access(_user uuid, _ip inet, _device_id uuid, _device text, _agent text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 DELETE FROM public.player_access_records WHERE last_seen < now() - interval '30 days';
 INSERT INTO public.player_access_records(user_id, fingerprint, ip, device_id, device)
 VALUES (_user, md5(coalesce(_ip::text,'') || '|' || coalesce(_device_id::text,'') || '|' || left(_agent,512)), _ip, _device_id, left(_device,160))
 ON CONFLICT(user_id,fingerprint) DO UPDATE SET last_seen=now(), device=EXCLUDED.device;
END $$;
REVOKE ALL ON FUNCTION public.record_player_access(uuid,inet,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_player_access(uuid,inet,uuid,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.admin_player_access(_player uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Yalnız administrator'; END IF;
 SELECT jsonb_build_object(
 'records', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT host(ip) AS ip, device, first_seen, last_seen FROM public.player_access_records WHERE user_id=_player AND last_seen >= now()-interval '30 days' ORDER BY last_seen DESC LIMIT 20) r),'[]'::jsonb),
 'matches', coalesce((SELECT jsonb_agg(to_jsonb(m)) FROM (
 SELECT p.id, p.login,
 bool_or(a.ip IS NOT NULL AND a.ip=b.ip) AS same_ip,
 bool_or(a.device_id IS NOT NULL AND a.device_id=b.device_id) AS same_device,
 max(b.last_seen) AS last_seen
 FROM public.player_access_records a JOIN public.player_access_records b ON b.user_id<>a.user_id AND ((a.ip IS NOT NULL AND a.ip=b.ip) OR (a.device_id IS NOT NULL AND a.device_id=b.device_id))
 JOIN public.profiles p ON p.id=b.user_id
 WHERE a.user_id=_player AND a.last_seen>=now()-interval '30 days' AND b.last_seen>=now()-interval '30 days'
 GROUP BY p.id,p.login ORDER BY max(b.last_seen) DESC LIMIT 50
 ) m),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_player_access(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_player_access(uuid) TO authenticated, service_role;