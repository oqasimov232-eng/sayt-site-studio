-- Go belongs to the original attacker/defender only; a swap also clears the rival fighter's stale choice.
CREATE OR REPLACE FUNCTION public.pvp_action(_action text, _target uuid DEFAULT NULL::uuid, _battle uuid DEFAULT NULL::uuid, _invitation uuid DEFAULT NULL::uuid, _attack integer DEFAULT NULL::integer, _defend integer DEFAULT NULL::integer, _round integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE p profiles; q profiles; b pvp_battles; m pvp_members; inv pvp_invitations; s record; bid uuid; t integer;
BEGIN PERFORM public.assert_game_access();
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 IF _action='start' THEN
  IF _target IS NULL OR _target=auth.uid() THEN RAISE EXCEPTION 'Yanlış rəqib'; END IF;
  PERFORM 1 FROM public.profiles WHERE id IN(auth.uid(),_target) ORDER BY id FOR UPDATE;
  SELECT * INTO p FROM public.profiles WHERE id=auth.uid(); SELECT * INTO q FROM public.profiles WHERE id=_target;
  IF q.id IS NULL THEN RAISE EXCEPTION 'Rəqib tapılmadı'; END IF;
  IF NOT public.pvp_target_online(q.id) THEN RAISE EXCEPTION 'Oyunçu oyunda deyil. Yalnız onlayn olan döyüşçülərə hücum etmək olar'; END IF;
  IF public.pvp_absent_attacker(q.id) IS NOT NULL THEN RAISE EXCEPTION 'Bu oyunçuya artıq hücum olunub. Oyuna qayıdana qədər yenidən hücum etmək olmaz'; END IF;
  IF abs(p.level-q.level)>1 THEN RAISE EXCEPTION 'Səviyyə fərqi 1-dən çoxdur. Bu oyunçuya hücum edə bilməzsiniz'; END IF;
  IF q.side='neytral' OR p.side='neytral' THEN RAISE EXCEPTION 'Neytral mövqedə döyüş mümkün deyil'; END IF;
  IF NOT public.duel_accepting(p.id,q.id) AND (q.shield_until>now() OR p.shield_until>now()) THEN RAISE EXCEPTION 'Qalxan aktivdir. Hücum mümkün deyil'; END IF;
  IF public.pvp_current(p.id) IS NOT NULL OR public.pvp_current(q.id) IS NOT NULL THEN RAISE EXCEPTION 'Oyunçu artıq döyüşdədir'; END IF;
  IF NOT public.duel_accepting(p.id,q.id) AND EXISTS(SELECT 1 FROM public.duel_requests WHERE status='pending' AND expires_at>now() AND (sender_id IN(p.id,q.id) OR recipient_id IN(p.id,q.id))) THEN RAISE EXCEPTION 'Cavab gözləyən duel təklifi var. Hücum mümkün deyil'; END IF;
  IF EXISTS(SELECT 1 FROM public.mob_battles WHERE user_id IN(p.id,q.id) AND status='active') OR EXISTS(SELECT 1 FROM public.dragon_members WHERE user_id IN(p.id,q.id) AND active) OR EXISTS(SELECT 1 FROM public.zombie_members WHERE user_id IN(p.id,q.id) AND active) THEN RAISE EXCEPTION 'Oyunçu başqa döyüşdədir'; END IF;
  INSERT INTO public.pvp_battles(attacker_id,defender_id,rank_reward) VALUES(p.id,q.id,public.pvp_rank_reward(p.side,q.side)) RETURNING id INTO bid;
  SELECT * INTO s FROM public.player_battle_stats(p.id);
  INSERT INTO public.pvp_members(battle_id,user_id,team,hp,max_hp,stats,fighting) VALUES(bid,p.id,0,greatest(s.hp,1),greatest(s.hp,1),to_jsonb(s),true);
  SELECT * INTO s FROM public.player_battle_stats(q.id);
  INSERT INTO public.pvp_members(battle_id,user_id,team,hp,max_hp,stats,fighting) VALUES(bid,q.id,1,greatest(s.hp,1),greatest(s.hp,1),to_jsonb(s),true);
  INSERT INTO public.system_messages(user_id,body) VALUES(q.id,p.login||' sizə hücum etdi. Döyüş otağı açıldı.');
  RETURN jsonb_build_object('battle',bid);
 END IF;
 IF _action IN('accept','decline') THEN
  SELECT * INTO inv FROM public.pvp_invitations WHERE id=_invitation AND recipient_id=auth.uid() AND status='pending' FOR UPDATE;
  IF inv.id IS NULL THEN RAISE EXCEPTION 'Çağırış tapılmadı'; END IF;
  _battle:=inv.battle_id;
 END IF;
 SELECT * INTO b FROM public.pvp_battles WHERE id=_battle AND status='active' FOR UPDATE;
 IF b.id IS NULL THEN RAISE EXCEPTION 'Döyüş artıq bitib'; END IF;
 IF b.is_duel AND _action IN('invite','accept','go') THEN RAISE EXCEPTION 'Duelə köməkçi qoşula bilməz'; END IF; PERFORM public.pvp_resolve(b.id);
 IF NOT EXISTS(SELECT 1 FROM public.pvp_battles WHERE id=b.id AND status='active') THEN RETURN jsonb_build_object('battle',b.id); END IF;
 SELECT * INTO b FROM public.pvp_battles WHERE id=b.id;
 IF _action='decline' THEN UPDATE public.pvp_invitations SET status='declined' WHERE id=inv.id; RETURN jsonb_build_object('battle',NULL); END IF;
 IF _action='accept' THEN
  PERFORM 1 FROM public.profiles WHERE id IN(auth.uid(),inv.sender_id) ORDER BY id FOR UPDATE;
  SELECT * INTO p FROM public.profiles WHERE id=inv.sender_id; SELECT * INTO q FROM public.profiles WHERE id=auth.uid();
  IF NOT public.pvp_battle_help_allowed(b.id,p.side,q.side,q.level) OR q.shield_until>now() OR public.pvp_current(q.id) IS NOT NULL THEN RAISE EXCEPTION 'Döyüşə qoşulmaq mümkün deyil'; END IF;
  IF EXISTS(SELECT 1 FROM public.mob_battles WHERE user_id=q.id AND status='active') OR EXISTS(SELECT 1 FROM public.dragon_members WHERE user_id=q.id AND active) OR EXISTS(SELECT 1 FROM public.zombie_members WHERE user_id=q.id AND active) THEN RAISE EXCEPTION 'Başqa döyüşdəsiniz'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=b.id AND user_id=p.id AND hp>0) THEN RAISE EXCEPTION 'Çağıran artıq məğlub olub'; END IF;
  SELECT * INTO s FROM public.player_battle_stats(q.id);
  INSERT INTO public.pvp_members(battle_id,user_id,team,hp,max_hp,stats) VALUES(b.id,q.id,inv.team,greatest(s.hp,1),greatest(s.hp,1),to_jsonb(s));
  UPDATE public.pvp_invitations SET status='accepted' WHERE id=inv.id;
  RETURN jsonb_build_object('battle',b.id);
 END IF;
 SELECT * INTO m FROM public.pvp_members WHERE battle_id=b.id AND user_id=auth.uid() AND (hp>0 OR (_action='go' AND user_id=(CASE WHEN team=0 THEN b.attacker_id ELSE b.defender_id END)));
 IF m.user_id IS NULL THEN RAISE EXCEPTION 'Döyüşdə iştirak etmirsiniz'; END IF;
 IF _action='hit' THEN
  IF NOT m.fighting THEN RAISE EXCEPTION 'Otaqda gözləyirsiniz. Döyüş növbəsi sizdə deyil'; END IF;
  IF _round IS NULL OR _round<>b.round THEN RAISE EXCEPTION 'Raund dəyişib. Səhifəni yeniləyin'; END IF;
  IF _attack IS NULL OR _defend IS NULL OR _attack NOT BETWEEN 0 AND 3 OR _defend NOT BETWEEN 0 AND 3 THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
  IF m.attack IS NOT NULL THEN RAISE EXCEPTION 'Bu raundda artıq seçim etmisiniz'; END IF;
  UPDATE public.pvp_members SET attack=_attack,defend=_defend WHERE battle_id=b.id AND user_id=auth.uid();
  PERFORM public.pvp_resolve(b.id);
 ELSIF _action='go' THEN
  IF m.user_id<>(CASE WHEN m.team=0 THEN b.attacker_id ELSE b.defender_id END) THEN RAISE EXCEPTION 'Növbəni dəyişmək icazəniz yoxdur'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=b.id AND user_id=_target AND team=m.team AND active AND hp>0 AND NOT fighting) THEN RAISE EXCEPTION 'Uyğun gözləyən döyüşçü deyil'; END IF;
  IF EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=b.id AND team=m.team AND fighting AND switched_at>now()-interval '60 seconds') THEN RAISE EXCEPTION 'Döyüşçünü dəyişmək üçün 1 dəqiqə tamam olmalıdır'; END IF;
  
  UPDATE public.pvp_members SET attack=NULL,defend=NULL WHERE battle_id=b.id AND team<>m.team AND fighting;
  UPDATE public.pvp_members SET fighting=false,attack=NULL,defend=NULL WHERE battle_id=b.id AND team=m.team AND fighting;
  UPDATE public.pvp_members SET fighting=true,switched_at=now(),attack=NULL,defend=NULL WHERE battle_id=b.id AND user_id=_target; UPDATE public.pvp_battles SET deadline=greatest(deadline,now()+interval '60 seconds') WHERE id=b.id;
 ELSIF _action='invite' THEN
  IF b.is_group THEN RAISE EXCEPTION 'Qrup döyüşündə kömək çağırmaq olmaz'; END IF;
  SELECT * INTO p FROM public.profiles WHERE id=auth.uid(); SELECT * INTO q FROM public.profiles WHERE id=_target;
  IF q.id IS NULL OR q.id=p.id OR NOT public.pvp_battle_help_allowed(b.id,p.side,q.side,q.level) OR q.shield_until>now() OR public.pvp_current(q.id) IS NOT NULL THEN RAISE EXCEPTION 'Uyğun köməkçi deyil'; END IF;
  INSERT INTO public.pvp_invitations(battle_id,sender_id,recipient_id,team) VALUES(b.id,p.id,q.id,m.team) ON CONFLICT(battle_id,recipient_id) DO UPDATE SET sender_id=EXCLUDED.sender_id,team=EXCLUDED.team,status='pending',created_at=now() WHERE pvp_invitations.status='declined';
 ELSE RAISE EXCEPTION 'Yanlış əməliyyat'; END IF;
 RETURN jsonb_build_object('battle',b.id);
END $function$;
