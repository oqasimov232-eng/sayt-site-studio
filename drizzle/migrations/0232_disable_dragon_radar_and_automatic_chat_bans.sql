-- [dragon-tick]
DO $patch$
DECLARE d text; old text := 'INSERT INTO public.bot_activity(user_id,kind,last_at)';
BEGIN
 d := pg_get_functiondef('public.bot_tick(uuid,text)'::regprocedure);
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'bot_tick insertion point missing'; END IF;
 EXECUTE replace(d,old,'IF _kind = ''dragon'' THEN RETURN; END IF; ' || old);
END $patch$;
CREATE OR REPLACE FUNCTION public.bot_tick_dragon() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
BEGIN
 IF auth.uid()=NEW.user_id AND EXISTS(SELECT 1 FROM public.mob_confirmation_state WHERE user_id=NEW.user_id AND wins>=50) THEN
  RAISE EXCEPTION 'Davam etmək üçün rəqəm təsdiqini tamamlayın.';
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION public.bot_tick_dragon() FROM PUBLIC,anon,authenticated;
-- [dragon-radar]
CREATE OR REPLACE FUNCTION public.dragon_radar_flagged(_uid uuid,_at timestamptz) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $fn$ SELECT false $fn$;
REVOKE ALL ON FUNCTION public.dragon_radar_flagged(uuid,timestamptz) FROM PUBLIC,anon,authenticated;
COMMENT ON FUNCTION public.dragon_radar_flagged(uuid,timestamptz) IS 'DEPRECATED: Dragon rhythm radar and reward penalties disabled; retained for existing callers.';
-- [manual-moderation]
CREATE OR REPLACE FUNCTION public.moderate_chat_insert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
BEGIN
 IF auth.uid() IS DISTINCT FROM NEW.user_id THEN RAISE EXCEPTION 'İcazə yoxdur'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=NEW.user_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.chat_bans WHERE user_id=NEW.user_id AND created_by IS NOT NULL AND until_at>now()) THEN RETURN NULL; END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION public.moderate_chat_insert() FROM PUBLIC,anon,authenticated;
DO $patch$
DECLARE d text; old text := 'FROM public.chat_bans WHERE user_id=_user AND until_at>now()';
BEGIN
 d := pg_get_functiondef('public.communication_ban_message(uuid,text)'::regprocedure);
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'communication ban fallback missing'; END IF;
 EXECUTE replace(d,old,'FROM public.chat_bans WHERE user_id=_user AND created_by IS NOT NULL AND until_at>now()');
END $patch$;