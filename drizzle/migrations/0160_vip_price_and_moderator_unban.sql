ALTER TABLE public.communication_bans ADD COLUMN IF NOT EXISTS revoked_by uuid;

CREATE OR REPLACE FUNCTION public.buy_vip(_days integer)
 RETURNS timestamp with time zone LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE p public.profiles; cost int; until timestamptz; BEGIN PERFORM public.assert_game_access();
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF _days NOT IN (1,30) THEN RAISE EXCEPTION 'Müddəti seçin'; END IF;
 cost := CASE WHEN _days=1 THEN 150 ELSE 1200 END;
 SELECT * INTO p FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 IF p.brilliant < cost THEN RAISE EXCEPTION 'Brilliant kifayət etmir'; END IF;
 until := greatest(coalesce(p.vip_until, now()), now()) + make_interval(days=>_days);
 UPDATE public.profiles SET brilliant=brilliant-cost, vip_until=until WHERE id=p.id;
 INSERT INTO public.system_messages(user_id,body) VALUES(p.id, p.login||', siz '||_days||' günlük VIP statusu '||cost||' Brilliant-a aldınız.');
 RETURN until; END $function$;

CREATE OR REPLACE FUNCTION public.admin_revoke_communication_ban(_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE b public.communication_bans;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_chat_staff(auth.uid()) THEN RAISE EXCEPTION 'Yalnız idarə heyəti'; END IF;
 SELECT * INTO b FROM public.communication_bans WHERE id=_id; IF NOT FOUND THEN RAISE EXCEPTION 'Ban tapılmadı'; END IF;
 IF NOT public.has_role(auth.uid(),'admin') AND b.created_by IS NOT NULL AND public.has_role(b.created_by,'admin') THEN RAISE EXCEPTION 'Administratorun verdiyi banı yalnız administrator aça bilər'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=b.user_id FOR UPDATE;
 UPDATE public.communication_bans SET revoked_at=now(), revoked_by=auth.uid() WHERE id=_id AND revoked_at IS NULL;
 IF b.scope='chat' THEN UPDATE public.chat_bans SET until_at=now() WHERE user_id=b.user_id AND until_at=b.until_at; END IF;
END $function$;