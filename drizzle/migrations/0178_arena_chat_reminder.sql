ALTER TABLE public.chat_messages ADD COLUMN system_link text;

CREATE OR REPLACE FUNCTION public.guard_chat_system_link() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NEW.system_link IS NOT NULL AND coalesce(current_setting('app.system_chat', true),'') <> 'on' THEN
  NEW.system_link := NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER chat_system_link_guard BEFORE INSERT OR UPDATE OF system_link ON public.chat_messages
FOR EACH ROW EXECUTE FUNCTION public.guard_chat_system_link();

CREATE OR REPLACE FUNCTION public.arena_chat_reminder() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE admin_uid uuid;
BEGIN
 IF EXISTS(SELECT 1 FROM public.chat_messages WHERE system_link='arena' AND created_at > now() - interval '12 hours') THEN RETURN; END IF;
 SELECT r.user_id INTO admin_uid FROM public.user_roles r JOIN public.profiles p ON p.id=r.user_id WHERE r.role='admin' ORDER BY p.created_at LIMIT 1;
 IF admin_uid IS NULL THEN RETURN; END IF;
 PERFORM set_config('request.jwt.claim.sub', admin_uid::text, true);
 PERFORM set_config('request.jwt.claims', json_build_object('sub', admin_uid, 'role', 'authenticated', 'iat', floor(extract(epoch FROM now()))::bigint)::text, true);
 PERFORM set_config('app.system_chat', 'on', true);
 INSERT INTO public.chat_messages(user_id, body, system_link)
 VALUES(admin_uid, 'Royal Castle turniri 1 saat sonra, saat 18:00-da açılır! Hazırlaşın.', 'arena');
 PERFORM set_config('app.system_chat', 'off', true);
END $$;
REVOKE ALL ON FUNCTION public.arena_chat_reminder() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arena_chat_reminder() TO service_role;

SELECT cron.schedule('arena-chat-reminder', '0 13 * * *', $$SELECT public.arena_chat_reminder()$$);