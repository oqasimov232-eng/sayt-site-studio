CREATE TABLE public.pvp_chat_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),battle_id uuid NOT NULL REFERENCES public.pvp_battles(id),user_id uuid NOT NULL REFERENCES public.profiles(id),body text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.pvp_chat_messages TO authenticated;
GRANT ALL ON public.pvp_chat_messages TO service_role;
ALTER TABLE public.pvp_chat_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY pvp_chat_member_read ON public.pvp_chat_messages FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.pvp_members pm WHERE pm.battle_id=pvp_chat_messages.battle_id AND pm.user_id=auth.uid()));
CREATE INDEX pvp_chat_room_time ON public.pvp_chat_messages(battle_id,created_at DESC);
CREATE TRIGGER a_communication_ban BEFORE INSERT ON public.pvp_chat_messages FOR EACH ROW EXECUTE FUNCTION public.guard_communication_ban();
CREATE TRIGGER pvp_chat_moderation BEFORE INSERT ON public.pvp_chat_messages FOR EACH ROW EXECUTE FUNCTION public.moderate_chat_insert();
CREATE OR REPLACE FUNCTION public.pvp_chat_send(_battle uuid,_body text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE mid uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 IF length(trim(_body)) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Mesaj 1–500 simvol olmalıdır'; END IF;
 PERFORM pg_advisory_xact_lock(731126);
 IF NOT EXISTS(SELECT 1 FROM public.pvp_members pm JOIN public.pvp_battles b ON b.id=pm.battle_id WHERE pm.battle_id=_battle AND pm.user_id=auth.uid() AND pm.active AND b.status='active') THEN RAISE EXCEPTION 'Bu döyüş otağında yazmaq icazəniz yoxdur'; END IF;
 INSERT INTO public.pvp_chat_messages(battle_id,user_id,body) VALUES(_battle,auth.uid(),trim(_body)) RETURNING id INTO mid;
 RETURN jsonb_build_object('ok',mid IS NOT NULL,'message',CASE WHEN mid IS NULL THEN 'Mesaj göndərilmədi. Çat qaydalarını yoxlayın.' ELSE NULL END);
END $$;
REVOKE ALL ON FUNCTION public.pvp_chat_send(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pvp_chat_send(uuid,text) TO authenticated;
REVOKE INSERT,UPDATE,DELETE ON public.pvp_chat_messages FROM anon,authenticated;
REVOKE SELECT ON public.pvp_chat_messages FROM anon;