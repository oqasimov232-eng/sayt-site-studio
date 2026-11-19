CREATE OR REPLACE FUNCTION public.pvp_read(_battle uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE bid uuid; bt pvp_battles; own pvp_members; caller profiles; members jsonb:='[]'; candidates jsonb:='[]'; invites jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 IF public.pvp_current(auth.uid()) IS NOT NULL OR EXISTS(SELECT 1 FROM public.duel_requests WHERE status='pending' AND expires_at<=now() AND auth.uid() IN(sender_id,recipient_id)) THEN PERFORM pg_advisory_xact_lock(731126); END IF;
 UPDATE public.duel_requests SET status='expired' WHERE status='pending' AND expires_at<=now() AND auth.uid() IN(sender_id,recipient_id); bid:=public.pvp_current(auth.uid());
 IF bid IS NOT NULL THEN PERFORM public.pvp_resolve(bid); END IF;
 UPDATE public.duel_requests SET status='expired' WHERE status='pending' AND expires_at<=now() AND auth.uid() IN(sender_id,recipient_id); bid:=public.pvp_current(auth.uid());
 IF _battle IS NOT NULL THEN
  IF NOT EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=_battle AND user_id=auth.uid()) THEN RAISE EXCEPTION 'Bu döyüş sizin deyil'; END IF;
  SELECT * INTO bt FROM public.pvp_battles WHERE id=_battle;
  SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',x.user_id,'team',x.team,'hp',x.hp,'max_hp',x.max_hp,'fighting',x.fighting,'switched_at',x.switched_at,'attack',CASE WHEN x.user_id=auth.uid() THEN x.attack ELSE NULL END,'defend',CASE WHEN x.user_id=auth.uid() THEN x.defend ELSE NULL END,'login',pr.login,'side',pr.side,'level',pr.level) ORDER BY x.team,x.user_id),'[]') INTO members FROM public.pvp_members x JOIN public.profiles pr ON pr.id=x.user_id WHERE x.battle_id=_battle;
  SELECT * INTO own FROM public.pvp_members WHERE battle_id=_battle AND user_id=auth.uid();
  SELECT * INTO caller FROM public.profiles WHERE id=auth.uid();
  IF bt.status='active' AND own.hp>0 AND NOT bt.is_duel THEN
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',q.id,'login',q.login,'side',q.side,'level',q.level)),'[]') INTO candidates FROM public.profiles q JOIN public.player_presence presence ON presence.user_id=q.id
   WHERE q.id<>caller.id AND public.pvp_help_allowed(caller.side,caller.level,q.side,q.level) AND coalesce(q.shield_until,now())<=now() AND public.pvp_current(q.id) IS NULL AND presence.last_seen>now()-interval '90 seconds'
   AND NOT EXISTS(SELECT 1 FROM public.pvp_invitations i WHERE i.battle_id=bt.id AND i.recipient_id=q.id)
   AND NOT EXISTS(SELECT 1 FROM public.mob_battles mb WHERE mb.user_id=q.id AND mb.status='active')
   AND NOT EXISTS(SELECT 1 FROM public.dragon_members dm WHERE dm.user_id=q.id AND dm.active)
   AND NOT EXISTS(SELECT 1 FROM public.zombie_members zm WHERE zm.user_id=q.id AND zm.active);
  END IF;
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'battle_id',i.battle_id,'login',pr.login)),'[]') INTO invites FROM public.pvp_invitations i JOIN public.pvp_battles battle ON battle.id=i.battle_id JOIN public.profiles pr ON pr.id=i.sender_id WHERE i.recipient_id=auth.uid() AND i.status='pending' AND battle.status='active';
 RETURN jsonb_build_object('server_now',now(),'active',bid,'active_is_duel',coalesce((SELECT is_duel FROM public.pvp_battles WHERE id=bid),false),'duel_requests',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',dr.id,'sender_id',dr.sender_id,'recipient_id',dr.recipient_id,'login',pr.login,'expires_at',dr.expires_at)),'[]') FROM public.duel_requests dr JOIN public.profiles pr ON pr.id=CASE WHEN dr.sender_id=auth.uid() THEN dr.recipient_id ELSE dr.sender_id END WHERE auth.uid() IN(dr.sender_id,dr.recipient_id) AND dr.status='pending' AND dr.expires_at>now()),'battle',CASE WHEN bt.id IS NULL THEN NULL ELSE to_jsonb(bt) END,'members',members,'candidates',candidates,'invitations',invites,'last_finished',(SELECT b2.id FROM public.pvp_battles b2 JOIN public.pvp_members m2 ON m2.battle_id=b2.id WHERE m2.user_id=auth.uid() AND b2.is_group AND b2.status='finished' AND b2.deadline>now()-interval '10 minutes' ORDER BY b2.deadline DESC LIMIT 1));
END $function$;