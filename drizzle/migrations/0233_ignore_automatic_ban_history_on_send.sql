DO $patch$
DECLARE d text; old text := 'FROM public.communication_bans WHERE user_id=_user AND scope IN(_scope,''both'')';
BEGIN
 d := pg_get_functiondef('public.communication_ban_message(uuid,text)'::regprocedure);
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'communication history lookup missing'; END IF;
 EXECUTE replace(d,old,'FROM public.communication_bans WHERE user_id=_user AND created_by IS NOT NULL AND scope IN(_scope,''both'')');
END $patch$;