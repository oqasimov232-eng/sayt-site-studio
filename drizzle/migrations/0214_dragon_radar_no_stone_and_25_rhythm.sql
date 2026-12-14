-- Rhythm radar now trips after 25 identical-tempo actions instead of 30.
CREATE OR REPLACE FUNCTION public.bot_tick(_uid uuid, _kind text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE prev timestamptz; g integer[]; gap integer; n integer; med numeric; mad numeric; t timestamptz := clock_timestamp();
BEGIN
 IF _uid IS NULL OR auth.uid() IS DISTINCT FROM _uid THEN RETURN; END IF;
 IF _kind <> 'mob' AND EXISTS(SELECT 1 FROM public.mob_confirmation_state WHERE user_id=_uid AND wins>=50) THEN
  RAISE EXCEPTION 'Davam etmək üçün rəqəm təsdiqini tamamlayın.';
 END IF;
 INSERT INTO public.bot_activity(user_id,kind,last_at) VALUES(_uid,_kind,t) ON CONFLICT (user_id,kind) DO NOTHING;
 IF FOUND THEN RETURN; END IF;
 SELECT last_at, gaps INTO prev, g FROM public.bot_activity WHERE user_id=_uid AND kind=_kind FOR UPDATE;
 gap := least(600000, greatest(0, round(extract(epoch FROM t-prev)*1000)))::integer;
 -- A pause over four seconds starts a new series; shorter gaps are one continuous run.
 IF gap > 4000 THEN g := '{}'; ELSE g := g || gap; END IF;
 n := coalesce(array_length(g,1),0);
 IF n >= 25 THEN
  SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY x) INTO med FROM unnest(g) x;
  SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY abs(x-med)) INTO mad FROM unnest(g) x;
  IF med >= 150 AND mad/med < 0.025 THEN
   PERFORM public.bot_flag(_uid, format('%s: 25 ardıcıl hərəkət eyni ritmlə (orta %s ms, kənarlaşma %s ms)',
    CASE _kind WHEN 'mob' THEN 'Mob döyüşü' WHEN 'dragon' THEN 'Draqon' ELSE 'Oyunçu döyüşü' END, round(med), round(mad)), true);
   g := '{}';
  ELSE
   g := g[n-19:n];
  END IF;
 END IF;
 UPDATE public.bot_activity SET last_at=t, gaps=g WHERE user_id=_uid AND kind=_kind;
END $function$;

-- [dragon-radar]
-- A player flagged during today's Dragon (rhythm, zero-miss run, or a script click from 21:00 Baku) gets no stone and no special item.
CREATE FUNCTION public.dragon_radar_flagged(_uid uuid, _at timestamptz) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS(SELECT 1 FROM public.bot_suspicions s WHERE s.user_id=_uid
  AND s.created_at >= (date_trunc('day', _at AT TIME ZONE 'Asia/Baku') AT TIME ZONE 'Asia/Baku') AND s.created_at <= _at
  AND (s.note LIKE 'Draqon:%' OR (s.note LIKE 'Skript kliki%' AND (s.created_at AT TIME ZONE 'Asia/Baku')::time >= time '21:00')))
$$;
REVOKE ALL ON FUNCTION public.dragon_radar_flagged(uuid,timestamptz) FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.dragon_action(_action text, _group uuid DEFAULT NULL::uuid, _name text DEFAULT ''::text, _direction integer DEFAULT NULL::integer, _version integer DEFAULT NULL::integer, _body text DEFAULT ''::text, _target uuid DEFAULT NULL::uuid, _box integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE radar boolean:=false; strong_drop boolean:=false; uid uuid:=auth.uid(); g dragon_groups; m dragon_members; rid uuid; hit integer; dealt integer; new_hp integer; cost integer; c game_consumables; it game_items; reward text; stats jsonb:='{}'; chat_id uuid; choice record; nick text; lvl integer;
BEGIN PERFORM public.assert_game_access();
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF _action IS NULL OR _action NOT IN('create','join','shoot','leave','chat','invite','box','accept','decline') THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
 IF _action<>'shoot' THEN PERFORM dragon_expire_caller(); END IF;
 IF _action IN ('create','join','invite','accept') AND NOT dragon_entry_open(clock_timestamp()) THEN RAISE EXCEPTION 'Qala Bakı vaxtı ilə yalnız 21:00–22:00 açıqdır'; END IF;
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
 IF _action IN ('join','shoot','chat','invite','accept') AND NOT dragon_fight_open(g.created_at,g.hp,clock_timestamp()) THEN RETURN jsonb_build_object('message','Qalanın döyüş vaxtı bitib.'); END IF;
 IF _action='decline' THEN UPDATE public.dragon_invites SET status='declined' WHERE group_id=g.id AND recipient_id=uid AND status='pending'; RETURN '{}'::jsonb; END IF;
 IF _action='accept' THEN
  IF NOT EXISTS(SELECT 1 FROM public.dragon_invites WHERE group_id=g.id AND recipient_id=uid AND status='pending') THEN RAISE EXCEPTION 'Dəvət tapılmadı'; END IF;
  _action:='join';
 END IF;
 IF _action='join' THEN
  IF g.status<>'active' THEN RAISE EXCEPTION 'Döyüş bitib'; END IF;
  IF EXISTS(SELECT 1 FROM dragon_members WHERE user_id=uid AND active) THEN RAISE EXCEPTION 'Artıq qrupdasınız'; END IF;
  IF EXISTS(SELECT 1 FROM dragon_members WHERE user_id=uid AND group_id=g.id) THEN RAISE EXCEPTION 'Bu qrupda döyüşünüz artıq bitib'; END IF;
  IF (SELECT count(*) FROM dragon_members WHERE group_id=g.id AND active)>=10 THEN RAISE EXCEPTION 'Qrup doludur (10 nəfər)'; END IF;
  INSERT INTO dragon_members(group_id,user_id) VALUES(g.id,uid); UPDATE public.dragon_invites SET status='accepted' WHERE group_id=g.id AND recipient_id=uid AND status='pending'; RETURN jsonb_build_object('group',g.id);
 END IF;
 IF _action='shoot' THEN
  IF NOT pg_try_advisory_xact_lock(hashtextextended('dragon-shot:' || uid::text, 0)) THEN RAISE EXCEPTION 'Oxunuz artıq göndərilir'; END IF;
  SELECT * INTO m FROM dragon_members WHERE group_id=g.id AND user_id=uid;
  IF m.user_id IS NULL THEN RAISE EXCEPTION 'Qrup üzvü deyilsiniz'; END IF;
  IF NOT m.active OR g.status<>'active' THEN RAISE EXCEPTION 'Qrupda döyüşünüz bitib'; END IF;
  IF _direction IS NULL OR _direction NOT BETWEEN 0 AND 3 OR _version IS DISTINCT FROM m.version THEN RAISE EXCEPTION 'Səhifəni yeniləyin'; END IF;
  -- No fixed cooldown: caller-scoped single-flight lock and instruction version prevent replays.
  IF _direction=m.direction THEN
   hit:=111+floor(random()*170)::integer;
   WITH o AS (SELECT hp FROM dragon_groups WHERE id=g.id AND hp>0 FOR UPDATE),
   u AS (UPDATE dragon_groups d SET hp=greatest(0,d.hp-hit), status=CASE WHEN d.hp-hit<=0 THEN 'won' ELSE d.status END FROM o WHERE d.id=g.id RETURNING d.hp, o.hp AS old_hp)
   SELECT old_hp-hp, hp INTO dealt, new_hp FROM u;
   IF dealt IS NULL THEN RAISE EXCEPTION 'Qrupda döyüşünüz bitib'; END IF;
   UPDATE dragon_members SET damage=damage+dealt,direction=floor(random()*4)::integer,version=version+1,last_shot=clock_timestamp() WHERE group_id=g.id AND user_id=uid;
   IF new_hp=0 THEN UPDATE dragon_members SET active=false WHERE group_id=g.id; RETURN jsonb_build_object('message','Qələbə! Əjdaha məğlub edildi.','shot',public.dragon_shot_snapshot(g.id)); END IF;
   RETURN jsonb_build_object('shot',public.dragon_shot_snapshot(g.id));
  ELSE
   UPDATE dragon_members SET hp=greatest(0,hp-200),active=(hp>200),direction=floor(random()*4)::integer,version=version+1,last_shot=clock_timestamp() WHERE group_id=g.id AND user_id=uid;
   IF NOT EXISTS(SELECT 1 FROM dragon_members WHERE group_id=g.id AND active) THEN UPDATE dragon_groups SET status='closed' WHERE id=g.id; END IF;
   RETURN jsonb_build_object('message',CASE WHEN m.hp<=200 THEN 'Canınız bitdi. Döyüşünüz sona çatdı.' ELSE 'Səhv mövqe: 200 can itirdiniz.' END,'shot',public.dragon_shot_snapshot(g.id));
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
  radar:=_box IN (4,5) AND public.dragon_radar_flagged(uid,clock_timestamp());
  IF _box=5 THEN
   PERFORM 1 FROM public.profiles WHERE id=uid FOR UPDATE;
   IF radar OR public.dragon_stone_claimed(uid,clock_timestamp()) THEN
    SELECT id,kind INTO choice FROM game_consumables WHERE kind='potion' AND boost_pct=40 AND potion_stat NOT IN ('heal','exp') ORDER BY random() LIMIT 1;
   ELSIF public.dragon_green_stone_wins(random()) THEN
    SELECT id,kind INTO choice FROM game_consumables WHERE kind='stone' AND boost_pct=10 AND name ILIKE '%yaşıl%' ORDER BY random() LIMIT 1;
   ELSE
    SELECT id,kind INTO choice FROM game_consumables WHERE (kind='potion' AND boost_pct=40 AND potion_stat NOT IN ('heal','exp')) OR (kind='stone' AND boost_pct=10 AND name ILIKE '%qara%' AND name NOT ILIKE '%yaşıl%') ORDER BY random() LIMIT 1;
   END IF;
  ELSE
   SELECT id,'item'::text AS kind INTO choice FROM game_items WHERE level=lvl ORDER BY random() LIMIT 1;
  END IF;
  IF choice.id IS NULL THEN RAISE EXCEPTION 'Qutu mükafatları kataloqda yoxdur'; END IF;
  PERFORM set_config('app.box_reward',uid::text,true);
  IF choice.kind='item' THEN
   SELECT * INTO it FROM game_items WHERE id=choice.id;
   IF _box=4 THEN
     PERFORM 1 FROM public.profiles WHERE id=uid FOR UPDATE;
     IF NOT radar AND NOT public.dragon_strong_item_claimed(uid,clock_timestamp()) THEN
      strong_drop:=public.dragon_strong_item_wins(random());
     END IF;
    END IF;
    stats:=CASE WHEN strong_drop THEN public.dragon_roll_50000_item_stats(to_jsonb(it)) ELSE public.roll_item_stats(it,'green') END;
   INSERT INTO player_items(user_id,item_id,rarity,stats,finder_id,price_paid) VALUES(uid,it.id,'green',stats,uid,it.price_gold); reward:=it.name;
  ELSE
   SELECT * INTO c FROM game_consumables WHERE id=choice.id;
   INSERT INTO player_consumables(user_id,consumable_id,kind) VALUES(uid,c.id,c.kind); reward:=c.name;
  END IF;
  PERFORM set_config('app.box_reward','0',true);
  INSERT INTO dragon_rewards(group_id,user_id,box,reward_name,strong_item) VALUES(g.id,uid,_box,reward,strong_drop);
  IF radar THEN INSERT INTO public.bot_suspicions(user_id,note) VALUES(uid, format('Draqon cəzası: radara düşdüyü üçün %s minlik qutudan yalnız «%s» verildi', CASE _box WHEN 5 THEN 70 ELSE 50 END, reward)); END IF;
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
  IF chat_id IS NOT NULL THEN DELETE FROM dragon_chat old WHERE old.group_id=g.id AND NOT EXISTS(SELECT 1 FROM (SELECT id FROM dragon_chat WHERE group_id=g.id ORDER BY created_at DESC,id DESC LIMIT 5) kept WHERE kept.id=old.id); END IF;
  RETURN jsonb_build_object('message',CASE WHEN chat_id IS NULL THEN 'Mesaj göndərilmədi: çat qaydası pozuldu.' ELSE 'Mesaj göndərildi.' END);
 ELSIF _action='invite' THEN
  IF _target IS NULL OR _target=uid OR NOT EXISTS(SELECT 1 FROM profiles WHERE id=_target) THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
  IF EXISTS(SELECT 1 FROM dragon_members WHERE group_id=g.id AND user_id=_target) THEN RAISE EXCEPTION 'Oyunçu artıq çağırılan qrupda iştirak edib'; END IF;
  INSERT INTO public.dragon_invites(group_id,sender_id,recipient_id) VALUES(g.id,uid,_target)
  ON CONFLICT(group_id,recipient_id) DO UPDATE SET sender_id=uid,status='pending',created_at=now() WHERE dragon_invites.status='declined';
  RETURN jsonb_build_object('message','Dəvət göndərildi.');
 END IF;
 RETURN jsonb_build_object('snapshot', public.dragon_read(g.id));
END $function$;
