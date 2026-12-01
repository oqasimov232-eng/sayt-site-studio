ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'room_moderator';

CREATE OR REPLACE FUNCTION public.is_chat_staff(_uid uuid) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $fn$
BEGIN
 RETURN EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_uid AND role::text IN('admin','room_moderator'));
END $fn$;
REVOKE ALL ON FUNCTION public.is_chat_staff(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_room_moderator(_login text,_grant boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE target uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Yalnız administrator'; END IF;
 SELECT id INTO target FROM public.profiles WHERE lower(login)=lower(btrim(coalesce(_login,''))) LIMIT 1;
 IF target IS NULL THEN RAISE EXCEPTION 'Bu ləqəbdə oyunçu tapılmadı'; END IF;
 IF _grant THEN
  INSERT INTO public.user_roles(user_id,role) VALUES(target,'room_moderator') ON CONFLICT (user_id,role) DO NOTHING;
 ELSE
  DELETE FROM public.user_roles WHERE user_id=target AND role::text='room_moderator';
 END IF;
END $fn$;
REVOKE ALL ON FUNCTION public.admin_set_room_moderator(text,boolean) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.admin_set_room_moderator(text,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.staff_list() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $fn$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'login',s.login,'side',s.side,'level',s.level,'role',s.staff_role) ORDER BY s.staff_order, lower(s.login)),'[]'::jsonb) INTO result FROM (
  SELECT p.id,p.login,p.side,p.level,
   CASE WHEN bool_or(r.role::text='admin') THEN 'admin' ELSE 'room_moderator' END AS staff_role,
   CASE WHEN bool_or(r.role::text='admin') THEN 0 ELSE 1 END AS staff_order
  FROM public.user_roles r JOIN public.profiles p ON p.id=r.user_id
  WHERE r.role::text IN('admin','room_moderator') GROUP BY p.id,p.login,p.side,p.level) s;
 RETURN result;
END $fn$;
REVOKE ALL ON FUNCTION public.staff_list() FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.staff_list() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_moderation_action(_action text, _id uuid DEFAULT NULL::uuid, _channel text DEFAULT 'chat_messages'::text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
 IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(),'admin') OR (_action='delete' AND public.is_chat_staff(auth.uid()))) THEN RAISE EXCEPTION 'Yalnız administrator'; END IF;
 IF _action='delete' THEN
  IF _channel='chat_messages' THEN DELETE FROM public.chat_messages WHERE id=_id;
  ELSIF _channel='clan_chat_messages' THEN DELETE FROM public.clan_chat_messages WHERE id=_id;
  ELSIF _channel='zombie_chat' THEN DELETE FROM public.zombie_chat WHERE id=_id;
  ELSE RAISE EXCEPTION 'Yanlış kanal'; END IF;
 ELSIF _action IN('ban','unban') THEN
  PERFORM 1 FROM public.profiles WHERE id=_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
  IF _action='ban' THEN INSERT INTO public.chat_bans(user_id,until_at,reason,created_by) VALUES(_id,now()+interval '1 hour','Administrator qərarı',auth.uid()) ON CONFLICT(user_id) DO UPDATE SET until_at=excluded.until_at,reason=excluded.reason,created_by=auth.uid(),created_at=now();
  ELSE UPDATE public.chat_bans SET until_at=now() WHERE user_id=_id; END IF;
 ELSIF _action IN('approve','reject') THEN
  UPDATE public.forum_topics SET approval_status=CASE WHEN _action='approve' THEN 'approved' ELSE 'rejected' END WHERE id=_id AND approval_status='pending';
 ELSE RAISE EXCEPTION 'Yanlış seçim'; END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_communication_ban(_player uuid, _scope text, _seconds integer, _reason text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE result uuid; duration_label text; caller_admin boolean;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_chat_staff(auth.uid()) THEN RAISE EXCEPTION 'Yalnız idarə heyəti'; END IF;
 caller_admin:=public.has_role(auth.uid(),'admin');
 IF _scope NOT IN('chat','mail','both') OR _seconds NOT IN(3600,10800,86400,259200,604800) OR coalesce(char_length(btrim(_reason)),0) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Müddət, bölmə və səbəb düzgün seçilməlidir'; END IF;
 IF NOT caller_admin AND public.is_chat_staff(_player) THEN RAISE EXCEPTION 'İdarə heyətinə ban vermək olmaz'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=_player FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
 INSERT INTO public.communication_bans(user_id,scope,duration_seconds,reason,created_by,until_at) VALUES(_player,_scope,_seconds,btrim(_reason),auth.uid(),now()+make_interval(secs=>_seconds)) RETURNING id INTO result;
 duration_label:=CASE _seconds WHEN 3600 THEN '1 saat' WHEN 10800 THEN '3 saat' WHEN 86400 THEN '1 gün' WHEN 259200 THEN '3 gün' WHEN 604800 THEN '1 həftə' END;
 INSERT INTO public.system_messages(user_id,body) VALUES(_player,CASE WHEN caller_admin THEN 'Administrator' ELSE 'Otaq Nəzarətçisi' END||' sizə '||duration_label||' müddətinə '||CASE _scope WHEN 'both' THEN 'çat və şəxsi mesaj' WHEN 'mail' THEN 'şəxsi mesaj' ELSE 'çat' END||' banı verdi. Səbəb: '||btrim(_reason));
 RETURN result;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_review_mail(_player uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE result jsonb; caller_admin boolean;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_chat_staff(auth.uid()) THEN RAISE EXCEPTION 'Yalnız idarə heyəti'; END IF;
 caller_admin:=public.has_role(auth.uid(),'admin');
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_player) THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
 IF NOT caller_admin AND public.has_role(_player,'admin') THEN RAISE EXCEPTION 'Administratorun yazışması açılmır'; END IF;
 INSERT INTO public.mail_audit_log(admin_id,target_id) VALUES(auth.uid(),_player);
 SELECT coalesce(jsonb_agg(to_jsonb(m)),'[]'::jsonb) INTO result FROM (SELECT pm.id,pm.body,pm.created_at,pm.sender_id,pm.recipient_id,s.login AS sender,r.login AS recipient FROM public.player_mail pm JOIN public.profiles s ON s.id=pm.sender_id JOIN public.profiles r ON r.id=pm.recipient_id WHERE (pm.sender_id=_player OR pm.recipient_id=_player) AND (caller_admin OR NOT EXISTS(SELECT 1 FROM public.user_roles ur WHERE ur.role::text='admin' AND ur.user_id IN(pm.sender_id,pm.recipient_id))) ORDER BY pm.created_at DESC LIMIT 100) m;
 RETURN result;
END $function$;