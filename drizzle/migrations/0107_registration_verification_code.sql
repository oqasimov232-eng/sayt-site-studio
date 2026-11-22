CREATE TABLE IF NOT EXISTS public.registration_attempts(id bigserial PRIMARY KEY, ip inet, device_id uuid, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.registration_attempts TO service_role;
GRANT USAGE ON SEQUENCE public.registration_attempts_id_seq TO service_role;
ALTER TABLE public.registration_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.registration_attempts FROM anon, authenticated;
CREATE INDEX IF NOT EXISTS registration_attempts_ip_idx ON public.registration_attempts(ip, created_at);
CREATE INDEX IF NOT EXISTS registration_attempts_device_idx ON public.registration_attempts(device_id, created_at);
CREATE OR REPLACE FUNCTION public.reserve_registration(_ip inet, _device uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF _device IS NULL THEN RETURN false; END IF;
 IF _ip IS NOT NULL THEN PERFORM pg_advisory_xact_lock(hashtext('reg-ip:' || _ip::text)); END IF;
 PERFORM pg_advisory_xact_lock(hashtext('reg-dev:' || _device::text));
 IF (SELECT count(*) FROM registration_attempts WHERE created_at > now()-interval '1 hour' AND ((_ip IS NOT NULL AND ip=_ip) OR device_id=_device)) >= 2 THEN RETURN false; END IF;
 DELETE FROM registration_attempts WHERE created_at < now()-interval '1 day';
 INSERT INTO registration_attempts(ip,device_id) VALUES(_ip,_device);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.reserve_registration(inet,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_registration(inet,uuid) TO service_role;
CREATE TABLE public.registration_codes(device_id uuid PRIMARY KEY, challenge_id uuid NOT NULL DEFAULT gen_random_uuid(), ip inet, code text NOT NULL CHECK(code ~ '^[0-9]{4}$'), expires_at timestamptz NOT NULL, failures integer NOT NULL DEFAULT 0, consumed boolean NOT NULL DEFAULT false);
GRANT ALL ON public.registration_codes TO service_role;
ALTER TABLE public.registration_codes ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.registration_code_issue(_ip inet,_device uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c registration_codes;
BEGIN
 IF _device IS NULL THEN RAISE EXCEPTION 'Cihaz müəyyən edilmədi'; END IF;
 INSERT INTO registration_codes(device_id,ip,code,expires_at) VALUES(_device,_ip,lpad(floor(random()*10000)::text,4,'0'),now()+interval '10 minutes')
 ON CONFLICT(device_id) DO UPDATE SET challenge_id=gen_random_uuid(),ip=excluded.ip,code=excluded.code,expires_at=excluded.expires_at,failures=0,consumed=false
 WHERE registration_codes.expires_at<=now() OR registration_codes.consumed OR registration_codes.ip IS DISTINCT FROM excluded.ip;
 SELECT * INTO c FROM registration_codes WHERE device_id=_device;
 RETURN jsonb_build_object('id',c.challenge_id,'code',c.code);
END $$;
REVOKE ALL ON FUNCTION public.registration_code_issue(inet,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.registration_code_issue(inet,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.registration_code_reserve(_ip inet,_device uuid,_challenge uuid,_code text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c registration_codes;
BEGIN
 SELECT * INTO c FROM registration_codes WHERE device_id=_device FOR UPDATE;
 IF NOT FOUND OR c.challenge_id<>_challenge OR c.ip IS DISTINCT FROM _ip OR c.consumed OR c.expires_at<=now() OR c.failures>=5 THEN RETURN 'expired'; END IF;
 IF _code IS NULL OR _code !~ '^[0-9]{4}$' OR c.code<>_code THEN
 UPDATE registration_codes SET failures=failures+1 WHERE device_id=_device;
 RETURN 'wrong';
 END IF;
 IF NOT reserve_registration(_ip,_device) THEN RETURN 'limited'; END IF;
 UPDATE registration_codes SET consumed=true WHERE device_id=_device;
 RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION public.registration_code_reserve(inet,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.registration_code_reserve(inet,uuid,uuid,text) TO service_role;