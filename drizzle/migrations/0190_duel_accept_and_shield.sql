CREATE OR REPLACE FUNCTION public.duel_accepting(_recipient uuid, _sender uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.duel_requests WHERE id::text=nullif(current_setting('app.duel_accept',true),'') AND status='pending' AND recipient_id=_recipient AND sender_id=_sender)
$$;
REVOKE ALL ON FUNCTION public.duel_accepting(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.duel_accepting(uuid,uuid) TO service_role;
DO $m$
DECLARE d text; n text;
BEGIN
 SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p WHERE p.proname='pvp_action' AND p.pronamespace='public'::regnamespace;
 IF position('duel_accepting' in d)=0 THEN
  n := replace(d,'IF q.shield_until>now() OR p.shield_until>now() THEN','IF NOT public.duel_accepting(p.id,q.id) AND (q.shield_until>now() OR p.shield_until>now()) THEN');
  IF n=d THEN RAISE EXCEPTION 'pvp_action shield anchor missing'; END IF;
  d := n;
  n := replace(d,'IF EXISTS(SELECT 1 FROM public.duel_requests WHERE status=''pending'' AND expires_at>now() AND','IF NOT public.duel_accepting(p.id,q.id) AND EXISTS(SELECT 1 FROM public.duel_requests WHERE status=''pending'' AND expires_at>now() AND');
  IF n=d THEN RAISE EXCEPTION 'pvp_action duel anchor missing'; END IF;
  EXECUTE n;
 END IF;
 SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p WHERE p.proname='duel_action' AND p.pronamespace='public'::regnamespace;
 IF position('app.duel_accept' in d)=0 THEN
  n := replace(d,'IF p.shield_until>now() OR q.shield_until>now() THEN RAISE EXCEPTION ''Qalxan aktivdir''; END IF;','');
  IF n=d THEN RAISE EXCEPTION 'duel_action shield anchor missing'; END IF;
  d := n;
  n := replace(d,'result:=public.pvp_action(''start'',_target=>r.sender_id);','PERFORM set_config(''app.duel_accept'',r.id::text,true); result:=public.pvp_action(''start'',_target=>r.sender_id); PERFORM set_config(''app.duel_accept'','''',true);');
  IF n=d THEN RAISE EXCEPTION 'duel_action accept anchor missing'; END IF;
  EXECUTE n;
 END IF;
END $m$;