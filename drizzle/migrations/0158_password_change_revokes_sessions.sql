CREATE TABLE public.password_resets(user_id uuid PRIMARY KEY, reset_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.password_resets TO service_role;
ALTER TABLE public.password_resets ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.session_stale() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $fn$
 SELECT EXISTS(SELECT 1 FROM public.password_resets r WHERE r.user_id=auth.uid() AND coalesce((auth.jwt()->>'iat')::bigint,0) < floor(extract(epoch FROM r.reset_at)))
$fn$;
REVOKE ALL ON FUNCTION public.session_stale() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.session_stale() TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.assert_game_access() RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $fn$
BEGIN
 IF public.game_account_blocked(auth.uid()) THEN RAISE EXCEPTION 'Oyuna girişiniz qadağan edilib'; END IF;
 IF public.session_stale() THEN RAISE EXCEPTION 'Parol dəyişdirilib, yenidən daxil olun'; END IF;
END $fn$;
REVOKE ALL ON FUNCTION public.assert_game_access() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.assert_game_access() TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.admin_revoke_sessions(_player uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
BEGIN
 INSERT INTO public.password_resets(user_id,reset_at) VALUES(_player,now()) ON CONFLICT(user_id) DO UPDATE SET reset_at=now();
 BEGIN
  DELETE FROM auth.sessions WHERE user_id=_player;
 EXCEPTION WHEN OTHERS THEN NULL;
 END;
END $fn$;
REVOKE ALL ON FUNCTION public.admin_revoke_sessions(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_revoke_sessions(uuid) TO service_role;