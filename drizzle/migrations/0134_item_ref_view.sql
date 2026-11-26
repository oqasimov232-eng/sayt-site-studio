CREATE OR REPLACE FUNCTION public.item_ref_view(_msg uuid, _no bigint)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid; r jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Oyuna daxil olun'; END IF;
 PERFORM public.assert_game_access();
 SELECT v.user_id INTO uid FROM (
  SELECT user_id, body FROM public.chat_messages WHERE id=_msg
  UNION ALL SELECT c.user_id, c.body FROM public.clan_chat_messages c WHERE c.id=_msg AND EXISTS(SELECT 1 FROM public.clan_members m WHERE m.user_id=auth.uid() AND m.clan_id=c.clan_id)
  UNION ALL SELECT sender_id, body FROM public.player_mail WHERE id=_msg AND auth.uid() IN (sender_id, recipient_id)
 ) v WHERE v.body ~ ('\[0*' || _no::text || '\]') LIMIT 1;
 IF uid IS NULL THEN RETURN NULL; END IF;
 SELECT jsonb_build_object('item_id',p.item_id,'id',p.id,'item_no',p.item_no,'equipped',p.equipped,'price_paid',p.price_paid,'user_id',p.user_id,'rarity',p.rarity,'stats',p.stats,'finder_id',p.finder_id,'enhancement_pct',p.enhancement_pct,'enhancement_count',p.enhancement_count,'login',coalesce(b.login,o.login),'finderLogin',f.login)
 INTO r FROM public.player_items p JOIN public.profiles o ON o.id=p.user_id LEFT JOIN public.profiles b ON b.id=p.bound_to LEFT JOIN public.profiles f ON f.id=p.finder_id
 WHERE p.item_no=_no AND p.user_id=uid;
 RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.item_ref_view(uuid,bigint) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.item_ref_view(uuid,bigint) TO authenticated;