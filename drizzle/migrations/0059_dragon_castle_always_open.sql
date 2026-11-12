CREATE TABLE public.dragon_groups(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL CHECK(char_length(btrim(name)) BETWEEN 1 AND 40),leader_id uuid NOT NULL REFERENCES public.profiles(id),hp integer NOT NULL DEFAULT 500000 CHECK(hp BETWEEN 0 AND 500000),status text NOT NULL DEFAULT 'active' CHECK(status IN('active','won','closed')),created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.dragon_groups TO authenticated; GRANT ALL ON public.dragon_groups TO service_role;
ALTER TABLE public.dragon_groups ENABLE ROW LEVEL SECURITY;
CREATE POLICY dragon_groups_read ON public.dragon_groups FOR SELECT TO authenticated USING(true);
CREATE TABLE public.dragon_members(group_id uuid NOT NULL REFERENCES public.dragon_groups(id),user_id uuid NOT NULL REFERENCES public.profiles(id),hp integer NOT NULL DEFAULT 2000 CHECK(hp BETWEEN 0 AND 2000),damage integer NOT NULL DEFAULT 0 CHECK(damage>=0),spent integer NOT NULL DEFAULT 0 CHECK(spent BETWEEN 0 AND damage),active boolean NOT NULL DEFAULT true,direction integer NOT NULL DEFAULT floor(random()*4)::integer CHECK(direction BETWEEN 0 AND 3),version integer NOT NULL DEFAULT 0,last_shot timestamptz,joined_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(group_id,user_id));
GRANT SELECT ON public.dragon_members TO authenticated; GRANT ALL ON public.dragon_members TO service_role;
ALTER TABLE public.dragon_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY dragon_members_own ON public.dragon_members FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE UNIQUE INDEX dragon_one_active_group ON public.dragon_members(user_id) WHERE active;
CREATE TABLE public.dragon_chat(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),group_id uuid NOT NULL REFERENCES public.dragon_groups(id),user_id uuid NOT NULL REFERENCES public.profiles(id),body text NOT NULL CHECK(char_length(btrim(body)) BETWEEN 1 AND 500),created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.dragon_chat TO authenticated; GRANT ALL ON public.dragon_chat TO service_role;
ALTER TABLE public.dragon_chat ENABLE ROW LEVEL SECURITY;
CREATE POLICY dragon_chat_members ON public.dragon_chat FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.dragon_members m WHERE m.group_id=dragon_chat.group_id AND m.user_id=auth.uid()));
CREATE TRIGGER a_communication_ban BEFORE INSERT ON public.dragon_chat FOR EACH ROW EXECUTE FUNCTION public.guard_communication_ban();
CREATE TRIGGER dragon_chat_moderation BEFORE INSERT ON public.dragon_chat FOR EACH ROW EXECUTE FUNCTION public.moderate_chat_insert();
CREATE INDEX dragon_chat_group_time ON public.dragon_chat(group_id,created_at DESC);
CREATE TABLE public.dragon_rewards(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),group_id uuid NOT NULL REFERENCES public.dragon_groups(id),user_id uuid NOT NULL REFERENCES public.profiles(id),box integer NOT NULL CHECK(box BETWEEN 1 AND 5),reward_name text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.dragon_rewards TO authenticated; GRANT ALL ON public.dragon_rewards TO service_role;
ALTER TABLE public.dragon_rewards ENABLE ROW LEVEL SECURITY;
CREATE POLICY dragon_rewards_own ON public.dragon_rewards FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE FUNCTION public.dragon_box_cost(_box integer) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT CASE _box WHEN 1 THEN 3000 WHEN 2 THEN 5000 WHEN 3 THEN 10000 WHEN 4 THEN 50000 WHEN 5 THEN 70000 END $$;
REVOKE ALL ON FUNCTION public.dragon_box_cost(integer) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.dragon_box_cost(integer) TO authenticated;
CREATE FUNCTION public.dragon_read(_group uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); rid uuid; result jsonb;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 rid:=_group; IF rid IS NULL THEN SELECT group_id INTO rid FROM dragon_members WHERE user_id=uid AND active LIMIT 1; END IF;
 SELECT jsonb_build_object('groups',coalesce((SELECT jsonb_agg(to_jsonb(g)) FROM (SELECT d.*, (SELECT count(*) FROM dragon_members WHERE group_id=d.id AND active) AS count FROM dragon_groups d WHERE status='active' OR id=rid ORDER BY created_at DESC LIMIT 100) g),'[]'::jsonb),'own', (SELECT to_jsonb(m) FROM dragon_members m WHERE group_id=rid AND user_id=uid),'group',(SELECT to_jsonb(g) FROM dragon_groups g WHERE id=rid),'members',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'login',p.login,'level',p.level,'side',p.side,'hp',m.hp,'damage',m.damage,'active',m.active)) FROM dragon_members m JOIN profiles p ON p.id=m.user_id WHERE m.group_id=rid),'[]'::jsonb),'chat',CASE WHEN EXISTS(SELECT 1 FROM dragon_members WHERE group_id=rid AND user_id=uid) THEN coalesce((SELECT jsonb_agg(to_jsonb(c)) FROM (SELECT c.id,c.body,c.created_at,p.id AS user_id,p.login,p.level,p.side FROM dragon_chat c JOIN profiles p ON p.id=c.user_id WHERE c.group_id=rid ORDER BY c.created_at DESC LIMIT 50) c),'[]'::jsonb) ELSE '[]'::jsonb END,'rewards',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT box,reward_name,created_at FROM dragon_rewards WHERE user_id=uid AND group_id=rid ORDER BY created_at DESC LIMIT 30) r),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.dragon_read(uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.dragon_read(uuid) TO authenticated;
CREATE FUNCTION public.dragon_action(_action text,_group uuid DEFAULT NULL,_name text DEFAULT '',_direction integer DEFAULT NULL,_version integer DEFAULT NULL,_body text DEFAULT '',_target uuid DEFAULT NULL,_box integer DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); g dragon_groups; m dragon_members; rid uuid; hit integer; cost integer; c game_consumables; it game_items; reward text; stats jsonb:='{}'; pcts jsonb:='{}'; k text; low_stat integer; low_pct integer; high_pct integer; chat_id uuid; choice record; nick text;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF _action IS NULL OR _action NOT IN('create','join','shoot','leave','chat','invite','box') THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
 PERFORM 1 FROM profiles WHERE id=uid FOR UPDATE;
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
  IF m.damage-m.spent<cost THEN RAISE EXCEPTION 'Zərbə xalınız kifayət etmir'; END IF;
  SELECT * INTO choice FROM (SELECT id,'item'::text AS kind FROM game_items WHERE name ILIKE '%ametist%' UNION ALL SELECT id,kind FROM game_consumables WHERE (kind='stone' AND boost_pct=10 AND (name ILIKE '%qara%' OR name ILIKE '%yaşıl%')) OR (kind='potion' AND boost_pct IN(30,40))) s ORDER BY random() LIMIT 1;
  IF choice.id IS NULL THEN RAISE EXCEPTION 'Qutu mükafatları kataloqda yoxdur'; END IF;
  IF choice.kind='item' THEN
   SELECT * INTO it FROM game_items WHERE id=choice.id;
   low_stat:=CASE WHEN _box=5 THEN 315 WHEN _box>=3 THEN 263 ELSE 70 END;
   low_pct:=CASE WHEN _box=5 THEN 11 ELSE 6 END; high_pct:=CASE WHEN _box=5 THEN 24 WHEN _box>=3 THEN 18 ELSE 12 END;
   FOREACH k IN ARRAY ARRAY['hp','defense','crit','anti_crit','dodge','anti_dodge'] LOOP
    stats:=stats||jsonb_build_object(k,low_stat+floor(random()*(351-low_stat))::integer);
   END LOOP;
   FOREACH k IN ARRAY ARRAY['crit','anti_crit','dodge','anti_dodge'] LOOP pcts:=pcts||jsonb_build_object(k,low_pct+floor(random()*(high_pct-low_pct+1))::integer); END LOOP;
   stats:=stats||jsonb_build_object('pct',pcts);
   INSERT INTO player_items(user_id,item_id,rarity,stats,finder_id,price_paid) VALUES(uid,it.id,'green',stats,uid,it.price_gold); reward:=it.name;
  ELSE
   SELECT * INTO c FROM game_consumables WHERE id=choice.id;
   INSERT INTO player_consumables(user_id,consumable_id,kind) VALUES(uid,c.id,c.kind); reward:=c.name;
  END IF;
  UPDATE dragon_members SET spent=spent+cost WHERE group_id=g.id AND user_id=uid;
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
   IF g.hp=hit THEN UPDATE dragon_members SET active=false WHERE group_id=g.id; END IF;
   RETURN jsonb_build_object('message','Əjdahaya '||hit||' zərbə vurdunuz.');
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