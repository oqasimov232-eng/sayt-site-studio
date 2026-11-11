ALTER TABLE public.chat_messages ADD COLUMN message_color text NOT NULL DEFAULT 'normal' CHECK (message_color IN ('normal','red','green','blue','orange'));
ALTER TABLE public.player_mail ADD COLUMN message_color text NOT NULL DEFAULT 'normal' CHECK (message_color IN ('normal','red','green','blue','orange'));
CREATE OR REPLACE FUNCTION public.validate_vip_message_color() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE sender uuid;
BEGIN
 IF TG_OP = 'UPDATE' THEN
   IF NEW.message_color IS NOT DISTINCT FROM OLD.message_color THEN RETURN NEW; END IF;
 END IF;
 IF NEW.message_color <> 'normal' THEN
   IF TG_TABLE_NAME = 'chat_messages' THEN sender := NEW.user_id; ELSE sender := NEW.sender_id; END IF;
   IF auth.uid() IS DISTINCT FROM sender OR NOT public.is_vip(sender) THEN RAISE EXCEPTION 'Rəngli yazı yalnız aktiv VIP istifadəçilər üçündür'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_vip_message_color() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER chat_vip_message_color BEFORE INSERT OR UPDATE OF message_color ON public.chat_messages FOR EACH ROW EXECUTE FUNCTION public.validate_vip_message_color();
CREATE TRIGGER mail_vip_message_color BEFORE INSERT OR UPDATE OF message_color ON public.player_mail FOR EACH ROW EXECUTE FUNCTION public.validate_vip_message_color();