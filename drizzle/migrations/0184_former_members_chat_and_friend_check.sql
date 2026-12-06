ALTER POLICY zombie_chat_read ON public.zombie_chat USING (EXISTS (SELECT 1 FROM public.zombie_members m WHERE m.room_id = zombie_chat.room_id AND m.user_id = auth.uid() AND m.active));

ALTER POLICY dragon_chat_members ON public.dragon_chat USING (EXISTS (SELECT 1 FROM public.dragon_members m WHERE m.group_id = dragon_chat.group_id AND m.user_id = auth.uid() AND m.active));

DO $$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef('public.dragon_read(uuid)'::regprocedure) INTO d;
  IF position('WHERE group_id=rid AND user_id=uid) THEN coalesce' in d) = 0 THEN
    RAISE EXCEPTION 'dragon_read chat check not found';
  END IF;
  EXECUTE replace(d, 'WHERE group_id=rid AND user_id=uid) THEN coalesce', 'WHERE group_id=rid AND user_id=uid AND active) THEN coalesce');
END $$;

REVOKE EXECUTE ON FUNCTION public.are_friends(uuid, uuid) FROM PUBLIC, anon, authenticated;