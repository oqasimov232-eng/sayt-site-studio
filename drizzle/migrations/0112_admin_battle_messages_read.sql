GRANT SELECT ON public.pvp_chat_messages, public.pvp_battles TO authenticated;
CREATE POLICY admin_battle_messages_read ON public.pvp_chat_messages FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY admin_battle_context_read ON public.pvp_battles FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));