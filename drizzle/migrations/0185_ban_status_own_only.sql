CREATE OR REPLACE FUNCTION public.game_account_blocked_any(_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$ SELECT _user IS NOT NULL AND NOT public.has_role(_user,'admin') AND (EXISTS(SELECT 1 FROM public.player_flood_blocks f WHERE f.user_id=_user AND f.blocked_until>now()) OR EXISTS(SELECT 1 FROM public.game_access_bans b WHERE b.revoked_at IS NULL AND (b.user_id=_user OR EXISTS(SELECT 1 FROM public.player_access_records a WHERE a.user_id=_user AND a.last_seen>=now()-interval '30 days' AND ((a.ip IS NOT NULL AND b.ips @> ARRAY[a.ip]) OR (a.device_id IS NOT NULL AND b.device_ids @> ARRAY[a.device_id])))))) $function$;

REVOKE EXECUTE ON FUNCTION public.game_account_blocked_any(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.game_account_blocked_any(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.game_account_blocked(_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$ SELECT CASE WHEN auth.uid() IS NOT NULL AND _user IS DISTINCT FROM auth.uid() AND NOT public.has_role(auth.uid(),'admin') THEN false ELSE public.game_account_blocked_any(_user) END $function$;

DO $$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO STRICT d FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname='yolka_ranked';
  IF position('public.game_account_blocked(y.user_id)' in d) = 0 THEN RAISE EXCEPTION 'yolka_ranked ban check not found'; END IF;
  EXECUTE replace(d, 'public.game_account_blocked(y.user_id)', 'public.game_account_blocked_any(y.user_id)');
END $$;