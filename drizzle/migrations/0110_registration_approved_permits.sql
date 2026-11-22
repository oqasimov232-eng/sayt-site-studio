CREATE TABLE public.registration_permits (
 challenge_id uuid PRIMARY KEY,
 device_id uuid NOT NULL,
 ip inet,
 expires_at timestamptz NOT NULL,
 completed_at timestamptz
);
GRANT ALL ON public.registration_permits TO service_role;
REVOKE ALL ON public.registration_permits FROM anon, authenticated;
ALTER TABLE public.registration_permits ENABLE ROW LEVEL SECURITY;
INSERT INTO public.registration_permits(challenge_id,device_id,ip,expires_at)
SELECT challenge_id,device_id,ip,expires_at FROM public.registration_codes
WHERE consumed AND expires_at>now() AND registered_challenge_id IS DISTINCT FROM challenge_id;
COMMENT ON COLUMN public.registration_codes.registered_challenge_id IS 'DEPRECATED: completion is recorded in registration_permits.completed_at';
CREATE OR REPLACE FUNCTION public.registration_code_reserve(_ip inet, _device uuid, _challenge uuid, _code text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.registration_codes;
BEGIN
 SELECT * INTO c FROM public.registration_codes WHERE device_id=_device FOR UPDATE;
 IF NOT FOUND OR c.challenge_id<>_challenge OR c.ip IS DISTINCT FROM _ip OR c.consumed OR c.expires_at<=now() OR c.failures>=5 THEN RETURN 'expired'; END IF;
 IF _code IS NULL OR _code !~ '^[0-9]{4}$' OR c.code<>_code THEN
  UPDATE public.registration_codes SET failures=failures+1 WHERE device_id=_device;
  RETURN 'wrong';
 END IF;
 IF NOT public.reserve_registration(_ip,_device) THEN RETURN 'limited'; END IF;
 INSERT INTO public.registration_permits(challenge_id,device_id,ip,expires_at)
 VALUES(_challenge,_device,_ip,now()+interval '10 minutes');
 UPDATE public.registration_codes SET consumed=true WHERE device_id=_device;
 RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION public.registration_code_reserve(inet,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.registration_code_reserve(inet,uuid,uuid,text) TO service_role;
CREATE OR REPLACE FUNCTION public.complete_registration(_device uuid,_challenge uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.registration_permits;
BEGIN
 SELECT * INTO p FROM public.registration_permits WHERE challenge_id=_challenge AND device_id=_device FOR UPDATE;
 IF NOT FOUND OR p.completed_at IS NOT NULL OR p.expires_at<=now() THEN
  RAISE EXCEPTION 'Kod etibarsızdır. Yoxlama kodunu yeniləyin.';
 END IF;
 IF NOT public.reserve_registration(p.ip,_device) THEN
  RAISE EXCEPTION 'Bu IP və ya cihazdan 1 saatda ən çox 2 qeydiyyat olar. Sonra cəhd edin.';
 END IF;
 INSERT INTO public.registration_attempts(ip,device_id) VALUES(p.ip,_device);
 UPDATE public.registration_permits SET completed_at=now() WHERE challenge_id=_challenge;
END $$;
REVOKE ALL ON FUNCTION public.complete_registration(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.complete_registration(uuid,uuid) TO service_role;