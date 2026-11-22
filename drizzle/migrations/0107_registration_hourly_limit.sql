CREATE TABLE IF NOT EXISTS public.registration_attempts(
  id bigserial PRIMARY KEY,
  ip inet,
  device_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS registration_attempts_ip_idx ON public.registration_attempts(ip, created_at);
CREATE INDEX IF NOT EXISTS registration_attempts_device_idx ON public.registration_attempts(device_id, created_at);
ALTER TABLE public.registration_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.registration_attempts FROM anon, authenticated;
GRANT ALL ON public.registration_attempts TO service_role;
GRANT USAGE ON SEQUENCE public.registration_attempts_id_seq TO service_role;

-- At most 2 sign-ups per IP or device per hour; per-key locks only.
CREATE OR REPLACE FUNCTION public.reserve_registration(_ip inet, _device uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _ip IS NOT NULL THEN PERFORM pg_advisory_xact_lock(hashtext('reg-ip:' || _ip::text)); END IF;
  PERFORM pg_advisory_xact_lock(hashtext('reg-dev:' || _device::text));
  IF (SELECT count(*) FROM registration_attempts
      WHERE created_at > now() - interval '1 hour'
        AND ((_ip IS NOT NULL AND ip = _ip) OR device_id = _device)) >= 2 THEN
    RETURN false;
  END IF;
  DELETE FROM registration_attempts WHERE created_at < now() - interval '1 day';
  INSERT INTO registration_attempts(ip, device_id) VALUES (_ip, _device);
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.reserve_registration(inet, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_registration(inet, uuid) TO service_role;
