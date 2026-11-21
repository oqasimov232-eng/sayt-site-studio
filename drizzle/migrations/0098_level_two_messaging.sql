SET LOCAL lock_timeout='1500ms';
CREATE OR REPLACE FUNCTION public.guard_message_level() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE sender uuid; lvl integer;
BEGIN
 sender:=CASE WHEN TG_TABLE_NAME='player_mail' THEN (to_jsonb(NEW)->>'sender_id')::uuid ELSE (to_jsonb(NEW)->>'user_id')::uuid END;
 IF public.has_role(sender,'admin') THEN RETURN NEW; END IF;
 SELECT level INTO lvl FROM public.profiles WHERE id=sender;
 IF coalesce(lvl,0)>=2 THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='player_mail' AND public.has_role((to_jsonb(NEW)->>'recipient_id')::uuid,'admin') THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='player_mail' AND pg_trigger_depth()>1 THEN RETURN NULL; END IF;
 RAISE EXCEPTION 'Mesaj yazmaq üçün ən azı 2-ci səviyyə tələb olunur. 1-ci səviyyədə yalnız administratora şəxsi mesaj yaza bilərsiniz.';
END $$;
REVOKE ALL ON FUNCTION public.guard_message_level() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER message_level_guard BEFORE INSERT ON public.player_mail FOR EACH ROW EXECUTE FUNCTION public.guard_message_level();
CREATE TRIGGER message_level_guard BEFORE INSERT ON public.chat_messages FOR EACH ROW EXECUTE FUNCTION public.guard_message_level();
CREATE TRIGGER message_level_guard BEFORE INSERT ON public.clan_chat_messages FOR EACH ROW EXECUTE FUNCTION public.guard_message_level();
CREATE TRIGGER message_level_guard BEFORE INSERT ON public.dragon_chat FOR EACH ROW EXECUTE FUNCTION public.guard_message_level();
CREATE TRIGGER message_level_guard BEFORE INSERT ON public.zombie_chat FOR EACH ROW EXECUTE FUNCTION public.guard_message_level();
CREATE TRIGGER message_level_guard BEFORE INSERT ON public.pvp_chat_messages FOR EACH ROW EXECUTE FUNCTION public.guard_message_level();