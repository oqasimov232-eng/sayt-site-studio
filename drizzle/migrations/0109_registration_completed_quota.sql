ALTER TABLE public.registration_codes ADD COLUMN registered_challenge_id uuid;
CREATE OR REPLACE FUNCTION public.reserve_registration(_ip inet, _device uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF _device IS NULL THEN RETURN false; END IF;
 IF _ip IS NOT NULL THEN PERFORM pg_advisory_xact_lock(hashtext('reg-ip:' || _ip::text)); END IF;
 PERFORM pg_advisory_xact_lock(hashtext('reg-dev:' || _device::text));
 RETURN (SELECT count(*) FROM public.registration_attempts WHERE created_at > now()-interval '1 hour' AND ((_ip IS NOT NULL AND ip=_ip) OR device_id=_device)) < 2;
END $$;
REVOKE ALL ON FUNCTION public.reserve_registration(inet,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_registration(inet,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.complete_registration(_device uuid,_challenge uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.registration_codes;
BEGIN
 SELECT * INTO c FROM public.registration_codes WHERE device_id=_device FOR UPDATE;
 IF NOT FOUND OR _challenge IS NULL OR c.challenge_id<>_challenge OR NOT c.consumed OR c.expires_at<=now() OR c.registered_challenge_id IS NOT DISTINCT FROM _challenge THEN
  RAISE EXCEPTION 'Kod etibarsızdır. Yoxlama kodunu yeniləyin.';
 END IF;
 IF NOT public.reserve_registration(c.ip,_device) THEN
  RAISE EXCEPTION 'Bu IP və ya cihazdan 1 saatda ən çox 2 qeydiyyat olar. Sonra cəhd edin.';
 END IF;
 INSERT INTO public.registration_attempts(ip,device_id) VALUES(c.ip,_device);
 UPDATE public.registration_codes SET registered_challenge_id=_challenge WHERE device_id=_device;
END $$;
REVOKE ALL ON FUNCTION public.complete_registration(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.complete_registration(uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m jsonb := NEW.raw_user_meta_data;
BEGIN
 PERFORM public.complete_registration((m->>'registration_device')::uuid,(m->>'registration_challenge')::uuid);
 INSERT INTO public.profiles (id,login,name,gender,about,side,referrer)
 VALUES (
 NEW.id,
 left(coalesce(nullif(m->>'login',''),split_part(NEW.email,'@',1)||'_'||substr(NEW.id::text,1,4)),15),
 left(coalesce(m->>'name',''),15),
 CASE WHEN m->>'gender'='xanim' THEN 'xanim' ELSE 'kisi' END,
 left(coalesce(m->>'about',''),200),
 CASE WHEN m->>'side'='vampir' THEN 'vampir' ELSE 'insan' END,
 nullif(left(coalesce(m->>'referrer',''),15),'')
 );
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;