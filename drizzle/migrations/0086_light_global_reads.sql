DO $m$
DECLARE d text;
BEGIN
 d := pg_get_functiondef('public.pvp_read(uuid)'::regprocedure);
 d := replace(d, ' PERFORM pg_advisory_xact_lock(731126);',
  ' IF public.pvp_current(auth.uid()) IS NOT NULL OR EXISTS(SELECT 1 FROM public.duel_requests WHERE status=''pending'' AND expires_at<=now()) THEN PERFORM pg_advisory_xact_lock(731126); END IF;');
 EXECUTE d;
 d := pg_get_functiondef('public.zombie_action(text,uuid,text,integer,text,uuid,text,integer)'::regprocedure);
 d := replace(d, ' PERFORM 1 FROM profiles WHERE id=uid FOR UPDATE;',
  ' IF _action=''refresh'' AND NOT EXISTS(SELECT 1 FROM zombie_members WHERE user_id=uid AND active) AND NOT EXISTS(SELECT 1 FROM zombie_rooms WHERE status<>''finished'' AND status<>''closed'' AND join_deadline<=now() LIMIT 1) THEN RETURN ''{}''::jsonb; END IF;
 PERFORM 1 FROM profiles WHERE id=uid FOR UPDATE;');
 EXECUTE d;
END $m$;
CREATE INDEX IF NOT EXISTS mob_battles_user_status_idx ON public.mob_battles(user_id, status);
CREATE INDEX IF NOT EXISTS mob_battles_user_completed_idx ON public.mob_battles(user_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS player_items_user_created_idx ON public.player_items(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS system_messages_user_read_idx ON public.system_messages(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS player_mail_recipient_read_idx ON public.player_mail(recipient_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS player_mail_sender_idx ON public.player_mail(sender_id, created_at DESC);
CREATE INDEX IF NOT EXISTS pvp_members_user_idx ON public.pvp_members(user_id);
CREATE INDEX IF NOT EXISTS duel_requests_pending_idx ON public.duel_requests(status, expires_at);
CREATE INDEX IF NOT EXISTS zombie_members_user_active_idx ON public.zombie_members(user_id, active);