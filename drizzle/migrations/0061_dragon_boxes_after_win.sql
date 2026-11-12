CREATE UNIQUE INDEX IF NOT EXISTS dragon_rewards_once ON public.dragon_rewards(group_id,user_id,box);
CREATE OR REPLACE FUNCTION public.dragon_action(_action text,_group uuid DEFAULT NULL,_name text DEFAULT '',_direction integer DEFAULT NULL,_version integer DEFAULT NULL,_body text DEFAULT '',_target uuid DEFAULT NULL,_box integer DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); g dragon_groups; m dragon_members; rid uuid; hit integer; cost integer; c game_consumables; it game_items; reward text; stats jsonb:='{}'; pcts jsonb:='{}'; k text; low_stat integer; high_stat integer; low_pct integer; high_pct integer; chat_id uuid; choice record; nick text; lvl integer;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF _action IS NULL OR _action NOT IN('create','join','shoot','leave','chat','invite','box') THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
 SELECT level INTO lvl FROM profiles WHERE id=uid FOR UPDATE;
 IF _action='create' THEN
  IF coalesce(char_length(btrim(_name)),0) NOT BETWEEN 1 AND 40 THEN RAISE EXCEPTION 'Qrup adı 1–40 simvol olmalıdır'; END IF;
  IF EXISTS(SELECT 1 FROM dragon_members WHERE user_id=uid AND active) THEN RAISE EXCEPTION 'Artıq qrupdasınız'; END IF;
  INSERT INTO dragon_groups(name,leader_id) VALUES(btrim(_name),uid) RETURNING id INTO rid;
  INSERT INTO dragon_members(group_id,user_id) VALUES(rid,uid);
  RETURN jsonb_build_object('group',rid);
 END IF;
 SELECT * INTO g FROM dragon_groups WHERE id=_group FOR UPDATE;
 IF g.id IS NULL THEN RAISE EXCEPTION 'Qrup tapılmadı'; END IF;
 IF _action='join' THEN
  IF g.status<>'active' THEN RAISE EXCEPTION 'Döyüş bitib'; END IF;
  IF EXISTS(SELECT 1 FROM dragon_members WHERE user_id=uid AND active) THEN RAISE EXCEPTION 'Artıq qrupdasınız'; END IF;
  IF EXISTS(SELECT 1 FROM dragon_members WHERE user_id=uid AND group_id=g.id) THEN RAISE EXCEPTION 'Bu qrupda döyüşünüz artıq bitib'; END IF;
  IF (SELECT count(*) FROM dragon_members WHERE group_id=g.id AND active)>=10 THEN RAISE EXCEPTION 'Qrup doludur (10 nəfər)'; END IF;
  INSERT INTO dragon_members(group_id,user_id) VALUES(g.id,uid); RETURN jsonb_build_object('group',g.id);
 END IF;
 SELECT * INTO m FROM dragon_members WHERE group_id=g.id AND user_id=uid FOR UPDATE;
 IF m.user_id IS NULL THEN RAISE EXCEPTION 'Qrup üzvü deyilsiniz'; END IF;
 IF _action='box' THEN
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
   low_stat:=CASE _box WHEN 1 THEN 70 WHEN 2 THEN 150 WHEN 3 THEN 220 WHEN 4 THEN 263 ELSE 315 END;
   high_stat:=CASE _box WHEN 1 THEN 150 WHEN 2 THEN 220 WHEN 3 THEN 300 ELSE 350 END;
   low_pct:=CASE WHEN _box=5 THEN 11 ELSE 6 END; high_pct:=CASE _box WHEN 1 THEN 10 WHEN 2 THEN 12 WHEN 3 THEN 15 WHEN 4 THEN 18 ELSE 24 END;
   FOREACH k IN ARRAY ARRAY['hp','defense','crit','anti_crit','dodge','anti_dodge'] LOOP
    stats:=stats||jsonb_build_object(k,low_stat+floor(random()*(high_stat-low_stat+1))::integer);
   END LOOP;
   FOREACH k IN ARRAY ARRAY['crit','anti_crit','dodge','anti_dodge'] LOOP pcts:=pcts||jsonb_build_object(k,low_pct+floor(random()*(high_pct-low_pct+1))::integer); END LOOP;
   stats:=stats||jsonb_build_object('pct',pcts);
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
 IF _action='shoot' THEN
  IF _direction IS NULL OR _direction NOT BETWEEN 0 AND 3 OR _version IS DISTINCT FROM m.version THEN RAISE EXCEPTION 'Səhifəni yeniləyin'; END IF;
  IF m.last_shot>clock_timestamp()-interval '800 milliseconds' THEN RAISE EXCEPTION 'Bir az gözləyin'; END IF;
  IF _direction=m.direction THEN
   hit:=least(g.hp,111+floor(random()*170)::integer);
   UPDATE dragon_groups SET hp=hp-hit,status=CASE WHEN hp-hit=0 THEN 'won' ELSE status END WHERE id=g.id;
   UPDATE dragon_members SET damage=damage+hit,direction=floor(random()*4)::integer,version=version+1,last_shot=clock_timestamp() WHERE group_id=g.id AND user_id=uid;
   IF g.hp=hit THEN UPDATE dragon_members SET active=false WHERE group_id=g.id; RETURN jsonb_build_object('message','Qələbə! Əjdaha məğlub edildi.'); END IF;
   RETURN '{}'::jsonb;
  ELSE
   UPDATE dragon_members SET hp=greatest(0,hp-200),active=(hp>200),direction=floor(random()*4)::integer,version=version+1,last_shot=clock_timestamp() WHERE group_id=g.id AND user_id=uid;
   IF NOT EXISTS(SELECT 1 FROM dragon_members WHERE group_id=g.id AND active) THEN UPDATE dragon_groups SET status='closed' WHERE id=g.id; END IF;
   RETURN jsonb_build_object('message',CASE WHEN m.hp<=200 THEN 'Canınız bitdi. Döyüşünüz sona çatdı.' ELSE 'Səhv mövqe: 200 can itirdiniz.' END);
  END IF;
 ELSIF _action='chat' THEN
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
END $$;
REVOKE ALL ON FUNCTION public.dragon_action(text,uuid,text,integer,integer,text,uuid,integer) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.dragon_action(text,uuid,text,integer,integer,text,uuid,integer) TO authenticated;