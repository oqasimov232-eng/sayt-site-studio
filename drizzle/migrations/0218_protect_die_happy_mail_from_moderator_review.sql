CREATE OR REPLACE FUNCTION public.admin_review_mail(_player uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public
AS $function$
DECLARE result jsonb; caller_admin boolean; protected_player constant uuid := 'f03ff3ec-7257-4ca7-87f3-438c3c7b548c';
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_chat_staff(auth.uid()) THEN RAISE EXCEPTION 'Yalnız idarə heyəti'; END IF;
 caller_admin:=public.has_role(auth.uid(),'admin');
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_player) THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
 IF NOT caller_admin AND _player=protected_player THEN RAISE EXCEPTION 'Bu oyunçunun şəxsi yazışmaları qorunur'; END IF;
 IF NOT caller_admin AND public.has_role(_player,'admin') THEN RAISE EXCEPTION 'Administratorun yazışması açılmır'; END IF;
 INSERT INTO public.mail_audit_log(admin_id,target_id) VALUES(auth.uid(),_player);
 SELECT coalesce(jsonb_agg(to_jsonb(m)),'[]'::jsonb) INTO result FROM (
 SELECT pm.id,pm.body,pm.created_at,pm.sender_id,pm.recipient_id,s.login AS sender,r.login AS recipient
 FROM public.player_mail pm JOIN public.profiles s ON s.id=pm.sender_id JOIN public.profiles r ON r.id=pm.recipient_id
 WHERE (pm.sender_id=_player OR pm.recipient_id=_player)
 AND (caller_admin OR (protected_player NOT IN(pm.sender_id,pm.recipient_id) AND NOT EXISTS(SELECT 1 FROM public.user_roles ur WHERE ur.role::text='admin' AND ur.user_id IN(pm.sender_id,pm.recipient_id))))
 ORDER BY pm.created_at DESC LIMIT 100) m;
 RETURN result;
END $function$;
REVOKE ALL ON FUNCTION public.admin_review_mail(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_review_mail(uuid) TO authenticated;
COMMENT ON FUNCTION public.admin_review_mail(uuid) IS 'Staff audit hides protected account correspondence from non-admin reviewers on either participant path; participant RLS remains unchanged.';