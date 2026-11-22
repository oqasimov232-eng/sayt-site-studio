CREATE OR REPLACE FUNCTION public.registration_code_issue(_ip inet,_device uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c registration_codes;
BEGIN
 IF _device IS NULL THEN RAISE EXCEPTION 'Cihaz müəyyən edilmədi'; END IF;
 INSERT INTO registration_codes(device_id,ip,code,expires_at) VALUES(_device,_ip,lpad(floor(random()*10000)::text,4,'0'),now()+interval '10 minutes')
 ON CONFLICT(device_id) DO UPDATE SET challenge_id=gen_random_uuid(),ip=excluded.ip,
 code=lpad(((registration_codes.code::integer+1+floor(random()*9999)::integer)%10000)::text,4,'0'),
 expires_at=excluded.expires_at,failures=0,consumed=false;
 SELECT * INTO c FROM registration_codes WHERE device_id=_device;
 RETURN jsonb_build_object('id',c.challenge_id,'code',c.code);
END $$;
REVOKE ALL ON FUNCTION public.registration_code_issue(inet,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.registration_code_issue(inet,uuid) TO service_role;