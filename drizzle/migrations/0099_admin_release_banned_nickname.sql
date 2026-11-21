SET LOCAL lock_timeout='1500ms';
CREATE OR REPLACE FUNCTION public.admin_release_nickname(_player uuid,_new text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Yalnız administrator'; END IF;
 IF public.has_role(_player,'admin') THEN RAISE EXCEPTION 'Administrator qadağan edilə bilməz'; END IF;
 IF _new !~ '^Silinib_[0-9a-f]{6}$' THEN RAISE EXCEPTION 'Yanlış ad'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.game_access_bans WHERE user_id=_player AND revoked_at IS NULL) THEN RAISE EXCEPTION 'Əvvəlcə oyun qadağası verilməlidir'; END IF;
 UPDATE public.profiles SET login=_new,auth_alias=_new WHERE id=_player;
END $$;
REVOKE ALL ON FUNCTION public.admin_release_nickname(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_release_nickname(uuid,text) TO authenticated,service_role;