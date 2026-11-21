CREATE OR REPLACE FUNCTION public.shield_action(_action text, _value integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE p profiles; cost integer; u timestamptz;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 SELECT * INTO p FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 IF public.pvp_current(p.id) IS NOT NULL THEN RAISE EXCEPTION 'Döyüş zamanı qalxan dəyişdirilə bilməz'; END IF;
 IF _action='buy' THEN
  cost:=CASE _value WHEN 1 THEN 5000 WHEN 3 THEN 50000 WHEN 24 THEN 50000 END;
  IF cost IS NULL THEN RAISE EXCEPTION 'Yanlış müddət'; END IF;
  u:=greatest(now(),coalesce(p.shield_until,now()))+make_interval(hours=>_value);
 ELSIF _action='open' THEN
  cost:=CASE _value WHEN 30 THEN 10000 WHEN 10 THEN 50000 WHEN 0 THEN 100000 END;
  IF cost IS NULL THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
  IF p.shield_until IS NULL OR p.shield_until<=now() THEN RAISE EXCEPTION 'Qalxan aktiv deyil'; END IF;
  u:=now()+make_interval(mins=>_value);
  IF u>=p.shield_until THEN RAISE EXCEPTION 'Qalxanın qalan vaxtı artıq daha azdır'; END IF;
 ELSE RAISE EXCEPTION 'Yanlış əməliyyat'; END IF;
 IF p.gold<cost THEN RAISE EXCEPTION 'Qızıl kifayət deyil'; END IF;
 UPDATE public.profiles SET gold=gold-cost,shield_until=u WHERE id=p.id;
 RETURN jsonb_build_object('until',u,'server_now',now());
END $function$;

CREATE OR REPLACE FUNCTION public.pvp_chat_send(_battle uuid, _body text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE mid uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 IF length(trim(_body)) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Mesaj 1–500 simvol olmalıdır'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.pvp_members pm JOIN public.pvp_battles b ON b.id=pm.battle_id WHERE pm.battle_id=_battle AND pm.user_id=auth.uid() AND pm.active AND b.status='active') THEN RAISE EXCEPTION 'Bu döyüş otağında yazmaq icazəniz yoxdur'; END IF;
 INSERT INTO public.pvp_chat_messages(battle_id,user_id,body) VALUES(_battle,auth.uid(),trim(_body)) RETURNING id INTO mid;
 RETURN jsonb_build_object('ok',mid IS NOT NULL,'message',CASE WHEN mid IS NULL THEN 'Mesaj göndərilmədi. Çat qaydalarını yoxlayın.' ELSE NULL END);
END $function$;

CREATE OR REPLACE FUNCTION public.duel_action(_action text, _target uuid DEFAULT NULL::uuid, _request uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r public.duel_requests; p public.profiles; q public.profiles; result jsonb; bid uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 UPDATE public.duel_requests SET status='expired' WHERE status='pending' AND expires_at<=now();
 IF _action='send' THEN
  IF _target IS NULL OR _target=auth.uid() THEN RAISE EXCEPTION 'Yanlış rəqib'; END IF;
  PERFORM 1 FROM public.profiles WHERE id IN(auth.uid(),_target) ORDER BY id FOR UPDATE;
  SELECT * INTO p FROM public.profiles WHERE id=auth.uid(); SELECT * INTO q FROM public.profiles WHERE id=_target;
  IF q.id IS NULL THEN RAISE EXCEPTION 'Rəqib tapılmadı'; END IF;
  IF abs(p.level-q.level)>1 THEN RAISE EXCEPTION 'Duel üçün səviyyə fərqi ən çox 1 olmalıdır'; END IF;
  IF p.side='neytral' OR q.side='neytral' THEN RAISE EXCEPTION 'Neytral mövqedə duel mümkün deyil'; END IF;
  IF NOT public.pvp_target_online(q.id) THEN RAISE EXCEPTION 'Oyunçu oyunda deyil'; END IF;
  IF p.shield_until>now() OR q.shield_until>now() THEN RAISE EXCEPTION 'Qalxan aktivdir'; END IF;
  IF public.pvp_current(p.id) IS NOT NULL OR public.pvp_current(q.id) IS NOT NULL OR EXISTS(SELECT 1 FROM public.mob_battles WHERE user_id IN(p.id,q.id) AND status='active') OR EXISTS(SELECT 1 FROM public.dragon_members WHERE user_id IN(p.id,q.id) AND active) OR EXISTS(SELECT 1 FROM public.zombie_members WHERE user_id IN(p.id,q.id) AND active) THEN RAISE EXCEPTION 'Oyunçu başqa döyüşdədir'; END IF;
  IF EXISTS(SELECT 1 FROM public.duel_requests WHERE status='pending' AND (sender_id IN(p.id,q.id) OR recipient_id IN(p.id,q.id))) THEN RAISE EXCEPTION 'Artıq cavab gözlənilən duel var'; END IF;
  INSERT INTO public.duel_requests(sender_id,recipient_id) VALUES(p.id,q.id) RETURNING * INTO r;
  INSERT INTO public.system_messages(user_id,body) VALUES(q.id,p.login||' sizi duelə çağırır. Təklifi 180 saniyə ərzində qəbul edə bilərsiniz.');
  RETURN jsonb_build_object('battle',NULL,'request',r.id);
 END IF;
 SELECT * INTO r FROM public.duel_requests WHERE id=_request AND auth.uid() IN(sender_id,recipient_id) FOR UPDATE;
 IF r.id IS NULL THEN RAISE EXCEPTION 'Duel tapılmadı'; END IF;
 IF r.status<>'pending' THEN RETURN jsonb_build_object('battle',NULL,'status',r.status); END IF;
 IF _action='cancel' AND r.sender_id=auth.uid() THEN UPDATE public.duel_requests SET status='cancelled' WHERE id=r.id;
 ELSIF _action='decline' AND r.recipient_id=auth.uid() THEN UPDATE public.duel_requests SET status='declined' WHERE id=r.id;
 ELSIF _action='accept' AND r.recipient_id=auth.uid() THEN
  result:=public.pvp_action('start',_target=>r.sender_id); bid:=(result->>'battle')::uuid;
  UPDATE public.pvp_battles SET is_duel=true,deadline=now()+interval '69 seconds' WHERE id=bid;
  UPDATE public.duel_requests SET status='accepted',battle_id=bid WHERE id=r.id;
  UPDATE public.duel_requests SET status='cancelled' WHERE status='pending' AND (sender_id IN(r.sender_id,r.recipient_id) OR recipient_id IN(r.sender_id,r.recipient_id));
  RETURN jsonb_build_object('battle',bid);
 ELSE RAISE EXCEPTION 'Duel əməliyyatına icazə yoxdur'; END IF;
 RETURN jsonb_build_object('battle',NULL);
END $function$;

CREATE OR REPLACE FUNCTION public.pvp_action(_action text, _target uuid DEFAULT NULL::uuid, _battle uuid DEFAULT NULL::uuid, _invitation uuid DEFAULT NULL::uuid, _attack integer DEFAULT NULL::integer, _defend integer DEFAULT NULL::integer, _round integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE p profiles; q profiles; b pvp_battles; m pvp_members; inv pvp_invitations; s record; bid uuid; t integer;
BEGIN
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
  IF q.shield_until>now() OR p.shield_until>now() THEN RAISE EXCEPTION 'Qalxan aktivdir. Hücum mümkün deyil'; END IF;
  IF public.pvp_current(p.id) IS NOT NULL OR public.pvp_current(q.id) IS NOT NULL THEN RAISE EXCEPTION 'Oyunçu artıq döyüşdədir'; END IF;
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
  IF NOT public.pvp_help_allowed(p.side,p.level,q.side,q.level) OR q.shield_until>now() OR public.pvp_current(q.id) IS NOT NULL THEN RAISE EXCEPTION 'Döyüşə qoşulmaq mümkün deyil'; END IF;
  IF EXISTS(SELECT 1 FROM public.mob_battles WHERE user_id=q.id AND status='active') OR EXISTS(SELECT 1 FROM public.dragon_members WHERE user_id=q.id AND active) OR EXISTS(SELECT 1 FROM public.zombie_members WHERE user_id=q.id AND active) THEN RAISE EXCEPTION 'Başqa döyüşdəsiniz'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=b.id AND user_id=p.id AND hp>0) THEN RAISE EXCEPTION 'Çağıran artıq məğlub olub'; END IF;
  SELECT * INTO s FROM public.player_battle_stats(q.id);
  INSERT INTO public.pvp_members(battle_id,user_id,team,hp,max_hp,stats) VALUES(b.id,q.id,inv.team,greatest(s.hp,1),greatest(s.hp,1),to_jsonb(s));
  UPDATE public.pvp_invitations SET status='accepted' WHERE id=inv.id;
  RETURN jsonb_build_object('battle',b.id);
 END IF;
 SELECT * INTO m FROM public.pvp_members WHERE battle_id=b.id AND user_id=auth.uid() AND hp>0;
 IF m.user_id IS NULL THEN RAISE EXCEPTION 'Döyüşdə iştirak etmirsiniz'; END IF;
 IF _action='hit' THEN
  IF NOT m.fighting THEN RAISE EXCEPTION 'Otaqda gözləyirsiniz. Döyüş növbəsi sizdə deyil'; END IF;
  IF _round IS NULL OR _round<>b.round THEN RAISE EXCEPTION 'Raund dəyişib. Səhifəni yeniləyin'; END IF;
  IF _attack IS NULL OR _defend IS NULL OR _attack NOT BETWEEN 0 AND 3 OR _defend NOT BETWEEN 0 AND 3 THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
  IF m.attack IS NOT NULL THEN RAISE EXCEPTION 'Bu raundda artıq seçim etmisiniz'; END IF;
  UPDATE public.pvp_members SET attack=_attack,defend=_defend WHERE battle_id=b.id AND user_id=auth.uid();
  PERFORM public.pvp_resolve(b.id);
 ELSIF _action='go' THEN
  IF NOT m.fighting AND m.user_id<>(CASE WHEN m.team=0 THEN b.attacker_id ELSE b.defender_id END) THEN RAISE EXCEPTION 'Növbəni dəyişmək icazəniz yoxdur'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=b.id AND user_id=_target AND team=m.team AND active AND hp>0 AND NOT fighting) THEN RAISE EXCEPTION 'Uyğun gözləyən döyüşçü deyil'; END IF;
  IF EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=b.id AND team=m.team AND fighting AND switched_at>now()-interval '60 seconds') THEN RAISE EXCEPTION 'Döyüşçünü dəyişmək üçün 1 dəqiqə tamam olmalıdır'; END IF;
  IF EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=b.id AND team=m.team AND fighting AND attack IS NOT NULL) THEN RAISE EXCEPTION 'Zərbə seçilib. Raundun bitməsini gözləyin'; END IF;
  UPDATE public.pvp_members SET fighting=false,attack=NULL,defend=NULL WHERE battle_id=b.id AND team=m.team AND fighting;
  UPDATE public.pvp_members SET fighting=true,switched_at=now(),attack=NULL,defend=NULL WHERE battle_id=b.id AND user_id=_target;
 ELSIF _action='invite' THEN
  IF b.is_group THEN RAISE EXCEPTION 'Qrup döyüşündə kömək çağırmaq olmaz'; END IF;
  SELECT * INTO p FROM public.profiles WHERE id=auth.uid(); SELECT * INTO q FROM public.profiles WHERE id=_target;
  IF q.id IS NULL OR q.id=p.id OR NOT public.pvp_help_allowed(p.side,p.level,q.side,q.level) OR q.shield_until>now() OR public.pvp_current(q.id) IS NOT NULL THEN RAISE EXCEPTION 'Uyğun köməkçi deyil'; END IF;
  INSERT INTO public.pvp_invitations(battle_id,sender_id,recipient_id,team) VALUES(b.id,p.id,q.id,m.team) ON CONFLICT(battle_id,recipient_id) DO NOTHING;
 ELSE RAISE EXCEPTION 'Yanlış əməliyyat'; END IF;
 RETURN jsonb_build_object('battle',b.id);
END $function$;

CREATE OR REPLACE FUNCTION public.pvp_read(_battle uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE bid uuid; bt pvp_battles; own pvp_members; caller profiles; members jsonb:='[]'; candidates jsonb:='[]'; invites jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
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

CREATE OR REPLACE FUNCTION public.dragon_action(_action text, _group uuid DEFAULT NULL::uuid, _name text DEFAULT ''::text, _direction integer DEFAULT NULL::integer, _version integer DEFAULT NULL::integer, _body text DEFAULT ''::text, _target uuid DEFAULT NULL::uuid, _box integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid:=auth.uid(); g dragon_groups; m dragon_members; rid uuid; hit integer; dealt integer; new_hp integer; cost integer; c game_consumables; it game_items; reward text; stats jsonb:='{}'; chat_id uuid; choice record; nick text; lvl integer;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF _action IS NULL OR _action NOT IN('create','join','shoot','leave','chat','invite','box') THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
 IF _action<>'shoot' THEN PERFORM dragon_expire_caller(); END IF;
 IF _action IN ('create','join','invite') AND NOT dragon_entry_open(clock_timestamp()) THEN RAISE EXCEPTION 'Qala Bakı vaxtı ilə yalnız 21:00–22:00 açıqdır'; END IF;
 IF _action='create' THEN
  IF coalesce(char_length(btrim(_name)),0) NOT BETWEEN 1 AND 40 THEN RAISE EXCEPTION 'Qrup adı 1–40 simvol olmalıdır'; END IF;
  IF EXISTS(SELECT 1 FROM dragon_members WHERE user_id=uid AND active) THEN RAISE EXCEPTION 'Artıq qrupdasınız'; END IF;
  INSERT INTO dragon_groups(name,leader_id) VALUES(btrim(_name),uid) RETURNING id INTO rid;
  INSERT INTO dragon_members(group_id,user_id) VALUES(rid,uid);
  RETURN jsonb_build_object('group',rid);
 END IF;
 IF _action IN ('shoot','chat') THEN SELECT * INTO g FROM dragon_groups WHERE id=_group;
 ELSE SELECT * INTO g FROM dragon_groups WHERE id=_group FOR UPDATE; END IF;
 IF g.id IS NULL THEN RAISE EXCEPTION 'Qrup tapılmadı'; END IF;
 IF _action IN ('join','shoot','chat','invite') AND NOT dragon_fight_open(g.created_at,g.hp,clock_timestamp()) THEN RETURN jsonb_build_object('message','Qalanın döyüş vaxtı bitib.'); END IF;
 IF _action='join' THEN
  IF g.status<>'active' THEN RAISE EXCEPTION 'Döyüş bitib'; END IF;
  IF EXISTS(SELECT 1 FROM dragon_members WHERE user_id=uid AND active) THEN RAISE EXCEPTION 'Artıq qrupdasınız'; END IF;
  IF EXISTS(SELECT 1 FROM dragon_members WHERE user_id=uid AND group_id=g.id) THEN RAISE EXCEPTION 'Bu qrupda döyüşünüz artıq bitib'; END IF;
  IF (SELECT count(*) FROM dragon_members WHERE group_id=g.id AND active)>=10 THEN RAISE EXCEPTION 'Qrup doludur (10 nəfər)'; END IF;
  INSERT INTO dragon_members(group_id,user_id) VALUES(g.id,uid); RETURN jsonb_build_object('group',g.id);
 END IF;
 IF _action='shoot' THEN
  SELECT * INTO m FROM dragon_members WHERE group_id=g.id AND user_id=uid;
  IF m.user_id IS NULL THEN RAISE EXCEPTION 'Qrup üzvü deyilsiniz'; END IF;
  IF NOT m.active OR g.status<>'active' THEN RAISE EXCEPTION 'Qrupda döyüşünüz bitib'; END IF;
  IF _direction IS NULL OR _direction NOT BETWEEN 0 AND 3 OR _version IS DISTINCT FROM m.version THEN RAISE EXCEPTION 'Səhifəni yeniləyin'; END IF;
  IF m.last_shot>clock_timestamp()-interval '800 milliseconds' THEN RAISE EXCEPTION 'Bir az gözləyin'; END IF;
  IF _direction=m.direction THEN
   hit:=111+floor(random()*170)::integer;
   WITH o AS (SELECT hp FROM dragon_groups WHERE id=g.id AND hp>0 FOR UPDATE),
   u AS (UPDATE dragon_groups d SET hp=greatest(0,d.hp-hit), status=CASE WHEN d.hp-hit<=0 THEN 'won' ELSE d.status END FROM o WHERE d.id=g.id RETURNING d.hp, o.hp AS old_hp)
   SELECT old_hp-hp, hp INTO dealt, new_hp FROM u;
   IF dealt IS NULL THEN RAISE EXCEPTION 'Qrupda döyüşünüz bitib'; END IF;
   UPDATE dragon_members SET damage=damage+dealt,direction=floor(random()*4)::integer,version=version+1,last_shot=clock_timestamp() WHERE group_id=g.id AND user_id=uid;
   IF new_hp=0 THEN UPDATE dragon_members SET active=false WHERE group_id=g.id; RETURN jsonb_build_object('message','Qələbə! Əjdaha məğlub edildi.'); END IF;
   RETURN '{}'::jsonb;
  ELSE
   UPDATE dragon_members SET hp=greatest(0,hp-200),active=(hp>200),direction=floor(random()*4)::integer,version=version+1,last_shot=clock_timestamp() WHERE group_id=g.id AND user_id=uid;
   IF NOT EXISTS(SELECT 1 FROM dragon_members WHERE group_id=g.id AND active) THEN UPDATE dragon_groups SET status='closed' WHERE id=g.id; END IF;
   RETURN jsonb_build_object('message',CASE WHEN m.hp<=200 THEN 'Canınız bitdi. Döyüşünüz sona çatdı.' ELSE 'Səhv mövqe: 200 can itirdiniz.' END);
  END IF;
 END IF;
 SELECT * INTO m FROM dragon_members WHERE group_id=g.id AND user_id=uid FOR UPDATE;
 IF m.user_id IS NULL THEN RAISE EXCEPTION 'Qrup üzvü deyilsiniz'; END IF;
 IF _action='box' THEN
  SELECT level INTO lvl FROM profiles WHERE id=uid;
  cost:=dragon_box_cost(_box); IF cost IS NULL THEN RAISE EXCEPTION 'Qutunu seçin'; END IF;
  IF g.status<>'won' OR g.hp>0 THEN RAISE EXCEPTION 'Qutular yalnız Əjdahanın canı 0 olduqda açılır'; END IF;
  IF m.damage<cost THEN RAISE EXCEPTION 'Zərbə xalınız kifayət etmir'; END IF;
  IF EXISTS(SELECT 1 FROM dragon_rewards WHERE group_id=g.id AND user_id=uid AND box=_box) THEN RAISE EXCEPTION 'Bu qutunu artıq açmısınız'; END IF;
  SELECT * INTO choice FROM (
   SELECT id,'item'::text AS kind FROM game_items WHERE level=lvl
   UNION ALL SELECT id,kind FROM game_consumables WHERE (_box=3 AND kind='potion' AND boost_pct=30) OR (_box IN(4,5) AND kind='potion' AND boost_pct=40) OR (_box=5 AND kind='stone' AND boost_pct=10 AND (name ILIKE '%qara%' OR name ILIKE '%yaşıl%'))
  ) s ORDER BY random() LIMIT 1;
  IF choice.id IS NULL THEN RAISE EXCEPTION 'Qutu mükafatları kataloqda yoxdur'; END IF;
  IF choice.kind='item' THEN
   SELECT * INTO it FROM game_items WHERE id=choice.id;
   stats:=roll_item_stats(it,'green');
   INSERT INTO player_items(user_id,item_id,rarity,stats,finder_id,price_paid) VALUES(uid,it.id,'green',stats,uid,it.price_gold); reward:=it.name;
  ELSE
   SELECT * INTO c FROM game_consumables WHERE id=choice.id;
   INSERT INTO player_consumables(user_id,consumable_id,kind) VALUES(uid,c.id,c.kind); reward:=c.name;
  END IF;
  INSERT INTO dragon_rewards(group_id,user_id,box,reward_name) VALUES(g.id,uid,_box,reward);
  RETURN jsonb_build_object('message',reward||' çantanıza göndərildi.');
 END IF;
 IF _action='leave' THEN
  UPDATE dragon_members SET active=false WHERE group_id=g.id AND user_id=uid;
  IF g.status='active' AND NOT EXISTS(SELECT 1 FROM dragon_members WHERE group_id=g.id AND active) THEN UPDATE dragon_groups SET status='closed' WHERE id=g.id; END IF;
  RETURN jsonb_build_object('message','Qrupu tərk etdiniz.');
 END IF;
 IF NOT m.active OR g.status<>'active' THEN RAISE EXCEPTION 'Qrupda döyüşünüz bitib'; END IF;
 IF _action='chat' THEN
  IF coalesce(char_length(btrim(_body)),0) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Mesaj 1–500 simvol olmalıdır'; END IF;
  INSERT INTO dragon_chat(group_id,user_id,body) VALUES(g.id,uid,btrim(_body)) RETURNING id INTO chat_id;
  RETURN jsonb_build_object('message',CASE WHEN chat_id IS NULL THEN 'Mesaj göndərilmədi: çat qaydası pozuldu.' ELSE 'Mesaj göndərildi.' END);
 ELSIF _action='invite' THEN
  IF _target IS NULL OR _target=uid OR NOT EXISTS(SELECT 1 FROM profiles WHERE id=_target) THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
  SELECT login INTO nick FROM profiles WHERE id=uid;
  IF NOT EXISTS(SELECT 1 FROM system_messages WHERE user_id=_target AND body=nick||' sizi Dragon Castle — '||g.name||' qrupuna çağırır. Qorxulu Qalalar → Dragon Castle bölməsindən qoşulun.' AND created_at>now()-interval '5 minutes') THEN
   INSERT INTO system_messages(user_id,body) VALUES(_target,nick||' sizi Dragon Castle — '||g.name||' qrupuna çağırır. Qorxulu Qalalar → Dragon Castle bölməsindən qoşulun.');
  END IF;
  RETURN jsonb_build_object('message','Dəvət göndərildi.');
 END IF;
 RETURN '{}'::jsonb;
END $function$;