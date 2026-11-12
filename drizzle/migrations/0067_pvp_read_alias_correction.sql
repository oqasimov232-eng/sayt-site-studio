CREATE OR REPLACE FUNCTION public.pvp_read(_battle uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE bid uuid; bt pvp_battles; own pvp_members; caller profiles; members jsonb:='[]'; candidates jsonb:='[]'; invites jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 PERFORM pg_advisory_xact_lock(731126);
 bid:=public.pvp_current(auth.uid());
 IF bid IS NOT NULL THEN PERFORM public.pvp_resolve(bid); END IF;
 bid:=public.pvp_current(auth.uid());
 IF _battle IS NOT NULL THEN
  IF NOT EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=_battle AND user_id=auth.uid()) THEN RAISE EXCEPTION 'Bu döyüş sizin deyil'; END IF;
  SELECT * INTO bt FROM public.pvp_battles WHERE id=_battle;
  SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',x.user_id,'team',x.team,'hp',x.hp,'max_hp',x.max_hp,'attack',CASE WHEN x.user_id=auth.uid() THEN x.attack ELSE NULL END,'defend',CASE WHEN x.user_id=auth.uid() THEN x.defend ELSE NULL END,'login',pr.login,'side',pr.side,'level',pr.level) ORDER BY x.team,x.user_id),'[]') INTO members FROM public.pvp_members x JOIN public.profiles pr ON pr.id=x.user_id WHERE x.battle_id=_battle;
  SELECT * INTO own FROM public.pvp_members WHERE battle_id=_battle AND user_id=auth.uid();
  SELECT * INTO caller FROM public.profiles WHERE id=auth.uid();
  IF bt.status='active' AND own.hp>0 THEN
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',q.id,'login',q.login,'side',q.side,'level',q.level)),'[]') INTO candidates FROM public.profiles q JOIN public.player_presence presence ON presence.user_id=q.id
   WHERE q.id<>caller.id AND public.pvp_help_allowed(caller.side,caller.level,q.side,q.level) AND coalesce(q.shield_until,now())<=now() AND public.pvp_current(q.id) IS NULL AND presence.last_seen>now()-interval '90 seconds'
   AND NOT EXISTS(SELECT 1 FROM public.pvp_invitations i WHERE i.battle_id=bt.id AND i.recipient_id=q.id)
   AND NOT EXISTS(SELECT 1 FROM public.mob_battles mb WHERE mb.user_id=q.id AND mb.status='active')
   AND NOT EXISTS(SELECT 1 FROM public.dragon_members dm WHERE dm.user_id=q.id AND dm.active)
   AND NOT EXISTS(SELECT 1 FROM public.zombie_members zm WHERE zm.user_id=q.id AND zm.active);
  END IF;
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'battle_id',i.battle_id,'login',pr.login)),'[]') INTO invites FROM public.pvp_invitations i JOIN public.pvp_battles battle ON battle.id=i.battle_id JOIN public.profiles pr ON pr.id=i.sender_id WHERE i.recipient_id=auth.uid() AND i.status='pending' AND battle.status='active';
 RETURN jsonb_build_object('server_now',now(),'active',bid,'battle',CASE WHEN bt.id IS NULL THEN NULL ELSE to_jsonb(bt) END,'members',members,'candidates',candidates,'invitations',invites);
END $$;
REVOKE ALL ON FUNCTION public.pvp_read(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pvp_read(uuid) TO authenticated;