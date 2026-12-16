CREATE OR REPLACE FUNCTION public.zombie_action(_action text, _room uuid DEFAULT NULL::uuid, _name text DEFAULT ''::text, _capacity integer DEFAULT 2, _difficulty text DEFAULT 'weak'::text, _target uuid DEFAULT NULL::uuid, _body text DEFAULT ''::text, _box integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid:=auth.uid(); r zombie_rooms; m zombie_members; inv zombie_invites; rid uuid; b uuid; mob uuid; lvl int; cnt int; cost int; pct int; c game_consumables; it game_items; rarity text; reward text;
BEGIN PERFORM public.assert_game_access();
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF _action IS NULL OR _action NOT IN('refresh','create','join','accept','decline','invite','start','attack','leave','chat','box') THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
 IF _action='refresh' AND NOT EXISTS(SELECT 1 FROM zombie_members WHERE user_id=uid AND active) AND NOT EXISTS(SELECT 1 FROM zombie_rooms WHERE status<>'finished' AND status<>'closed' AND join_deadline<=now() LIMIT 1) THEN RETURN '{}'::jsonb; END IF;
 PERFORM 1 FROM profiles WHERE id=uid FOR UPDATE;
 PERFORM zombie_expire();
 IF _action='refresh' THEN RETURN '{}'::jsonb; END IF;
 SELECT level INTO lvl FROM profiles WHERE id=uid;
 IF _action='create' THEN
  IF EXISTS(SELECT 1 FROM zombie_members WHERE user_id=uid AND active) THEN RAISE EXCEPTION 'Siz artıq qrupdasınız'; END IF;
  IF char_length(btrim(_name)) NOT BETWEEN 1 AND 40 OR _capacity NOT IN(2,3,4) OR _difficulty NOT IN('weak','simple','medium','strong') THEN RAISE EXCEPTION 'Otaq məlumatlarını düzgün daxil edin'; END IF;
  INSERT INTO zombie_rooms(name,leader_id,capacity,difficulty) VALUES(btrim(_name),uid,_capacity,_difficulty) RETURNING id INTO rid;
  INSERT INTO zombie_members(room_id,user_id) VALUES(rid,uid);
  RETURN jsonb_build_object('room',rid);
 END IF;
 SELECT * INTO r FROM zombie_rooms WHERE id=_room FOR UPDATE;
 IF r.id IS NULL THEN RAISE EXCEPTION 'Otaq tapılmadı'; END IF;
 IF _action='decline' THEN UPDATE zombie_invites SET status='declined' WHERE room_id=r.id AND recipient_id=uid AND status='pending'; RETURN '{}'::jsonb; END IF;
 IF _action IN('join','accept') THEN
  IF r.status<>'waiting' THEN RAISE EXCEPTION 'Qrupa qoşulmaq mümkün deyil'; END IF;
  IF EXISTS(SELECT 1 FROM zombie_members WHERE user_id=uid AND active) THEN RAISE EXCEPTION 'Siz artıq qrupdasınız'; END IF;
  IF _action='accept' AND NOT EXISTS(SELECT 1 FROM zombie_invites WHERE room_id=r.id AND recipient_id=uid AND status='pending') THEN RAISE EXCEPTION 'Dəvət tapılmadı'; END IF;
  IF (SELECT count(*) FROM zombie_members WHERE room_id=r.id AND active)>=r.capacity THEN RAISE EXCEPTION 'Qrup doludur'; END IF;
  INSERT INTO zombie_members(room_id,user_id) VALUES(r.id,uid) ON CONFLICT(room_id,user_id) DO UPDATE SET active=true,deadline=NULL;
  UPDATE zombie_invites SET status='accepted' WHERE room_id=r.id AND recipient_id=uid AND status='pending';
  RETURN jsonb_build_object('room',r.id);
 END IF;
 SELECT * INTO m FROM zombie_members WHERE room_id=r.id AND user_id=uid FOR UPDATE;
 IF _action='box' THEN
  IF m.user_id IS NULL THEN RAISE EXCEPTION 'Qrup üzvü deyilsiniz'; END IF;
  cost:=CASE _box WHEN 1 THEN 3000 WHEN 2 THEN 5000 WHEN 3 THEN 10000 WHEN 4 THEN 50000 WHEN 5 THEN 70000 ELSE NULL END;
  IF cost IS NULL THEN RAISE EXCEPTION 'Qutunu seçin'; END IF;
  IF m.points<cost THEN RAISE EXCEPTION 'Xal kifayət etmir'; END IF;
  IF _box=ANY(m.opened_boxes) THEN RAISE EXCEPTION 'Bu qutunu artıq açmısınız'; END IF;
  IF _box=1 THEN
   IF bag_item_count(uid)>=public.player_bag_capacity(uid) THEN RAISE EXCEPTION 'Çanta doludur'; END IF;
   SELECT * INTO it FROM game_items WHERE level=lvl AND in_shop ORDER BY random() LIMIT 1;
   IF it.id IS NULL THEN RAISE EXCEPTION 'Bu səviyyə üçün əşya yoxdur'; END IF;
   rarity:=CASE WHEN random()<0.2 THEN 'green' ELSE 'blue' END;
   INSERT INTO player_items(user_id,item_id,price_paid,rarity,stats,finder_id) VALUES(uid,it.id,it.price_gold,rarity,roll_item_stats(it,rarity),uid); reward:=it.name;
  ELSE
   pct:=CASE _box WHEN 2 THEN 10 WHEN 3 THEN 20 WHEN 4 THEN 30 ELSE NULL END;
   SELECT * INTO c FROM game_consumables WHERE (_box=5 AND kind='stone' AND name ILIKE '%qara%') OR (_box IN(2,3,4) AND kind='potion' AND potion_stat<>'exp' AND boost_pct=pct) ORDER BY random() LIMIT 1;
   IF c.id IS NULL THEN RAISE EXCEPTION 'Qutunun mükafatı kataloqda yoxdur'; END IF;
   IF c.kind='stone' AND bag_item_count(uid)>=public.player_bag_capacity(uid) THEN RAISE EXCEPTION 'Çanta doludur'; END IF;
   INSERT INTO player_consumables(user_id,consumable_id,kind) VALUES(uid,c.id,c.kind); reward:=c.name;
  END IF;
  UPDATE zombie_members SET opened_boxes=array_append(opened_boxes,_box) WHERE room_id=r.id AND user_id=uid;
  RETURN jsonb_build_object('message',reward||' çantanıza göndərildi.');
 END IF;
 IF m.user_id IS NULL OR NOT m.active OR r.status='closed' THEN RAISE EXCEPTION 'Qrup artıq aktiv deyil'; END IF;
 IF _action='leave' THEN
  IF EXISTS(SELECT 1 FROM mob_battles WHERE user_id=uid AND status='active' AND zombie_room_id=r.id) THEN RAISE EXCEPTION 'Əvvəl döyüşü tamamlayın'; END IF;
  UPDATE zombie_members SET active=false WHERE room_id=r.id AND user_id=uid;
  IF NOT EXISTS(SELECT 1 FROM zombie_members WHERE room_id=r.id AND active) THEN UPDATE zombie_rooms SET status='closed' WHERE id=r.id;
  ELSIF r.leader_id=uid THEN UPDATE zombie_rooms SET leader_id=(SELECT user_id FROM zombie_members WHERE room_id=r.id AND active ORDER BY joined_at LIMIT 1) WHERE id=r.id; END IF;
 ELSIF _action='invite' THEN
  IF r.status<>'waiting' OR _target IS NULL OR _target=uid THEN RAISE EXCEPTION 'Dəvət mümkün deyil'; END IF;
  IF NOT EXISTS(SELECT 1 FROM player_presence WHERE user_id=_target AND last_seen>now()-interval '10 minutes') THEN RAISE EXCEPTION 'Oyunçu onlayn deyil'; END IF;
  INSERT INTO zombie_invites(room_id,sender_id,recipient_id) VALUES(r.id,uid,_target) ON CONFLICT(room_id,recipient_id) DO UPDATE SET sender_id=uid,status='pending',created_at=now() WHERE zombie_invites.status='declined';
 ELSIF _action='start' THEN
  IF r.leader_id<>uid OR r.status<>'waiting' THEN RAISE EXCEPTION 'Yalnız qrup rəhbəri başlada bilər'; END IF;
  IF (SELECT count(*) FROM zombie_members WHERE room_id=r.id AND active)<2 THEN RAISE EXCEPTION 'Ən azı 2 döyüşçü tələb olunur'; END IF;
  UPDATE zombie_rooms SET status='active' WHERE id=r.id;
  UPDATE zombie_members SET deadline=now()+interval '180 seconds' WHERE room_id=r.id AND active;
 ELSIF _action='chat' THEN
  IF char_length(btrim(_body)) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Mesaj 1–500 simvol olmalıdır'; END IF;
  INSERT INTO zombie_chat(room_id,user_id,body) VALUES(r.id,uid,btrim(_body));
 ELSIF _action='attack' THEN
  IF r.status<>'active' OR m.deadline<=now() THEN RAISE EXCEPTION 'Zərbə vaxtı bitib'; END IF;
  SELECT id INTO b FROM mob_battles WHERE user_id=uid AND status='active';
  IF b IS NOT NULL THEN RETURN jsonb_build_object('battle',b); END IF;
  SELECT id INTO mob FROM game_mobs WHERE level=lvl ORDER BY random() LIMIT 1;
  IF mob IS NULL THEN RAISE EXCEPTION 'Bu səviyyədə mob yoxdur'; END IF;
  b:=start_mob_battle(mob);
  UPDATE mob_battles SET castle_origin='zombie',zombie_room_id=r.id,zombie_hit_deadline=m.deadline WHERE id=b AND user_id=uid;
 END IF;
 RETURN jsonb_build_object('room',r.id,'battle',b);
END $function$;
