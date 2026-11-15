CREATE TABLE public.player_bag_upgrades (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 capacity integer NOT NULL,
 purchased_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 CONSTRAINT bag_upgrade_capacity CHECK (capacity IN (34,50,150,200))
);
GRANT SELECT ON public.player_bag_upgrades TO authenticated;
GRANT ALL ON public.player_bag_upgrades TO service_role;
ALTER TABLE public.player_bag_upgrades ENABLE ROW LEVEL SECURITY;
CREATE POLICY bag_upgrade_owner_read ON public.player_bag_upgrades FOR SELECT TO authenticated USING (user_id=auth.uid());

CREATE FUNCTION public.player_bag_capacity(_uid uuid) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT coalesce((SELECT capacity FROM public.player_bag_upgrades WHERE user_id=_uid AND expires_at>now()),24)
$$;
REVOKE ALL ON FUNCTION public.player_bag_capacity(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.player_bag_capacity(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.bag_item_count(_uid uuid) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT ((SELECT count(*) FROM public.player_items WHERE user_id=_uid AND NOT equipped AND NOT on_auction)+(SELECT count(*) FROM public.player_consumables WHERE user_id=_uid AND kind='stone' AND NOT on_auction))::integer
$$;
REVOKE ALL ON FUNCTION public.bag_item_count(uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.bag_upgrade_read() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); expiry timestamptz;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 SELECT expires_at INTO expiry FROM player_bag_upgrades WHERE user_id=uid AND expires_at>now();
 RETURN jsonb_build_object('capacity',player_bag_capacity(uid),'count',bag_item_count(uid),'expires_at',expiry,'server_now',floor(extract(epoch FROM now())*1000)::bigint);
END $$;
REVOKE ALL ON FUNCTION public.bag_upgrade_read() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bag_upgrade_read() TO authenticated,service_role;

CREATE FUNCTION public.buy_bag_upgrade(_capacity integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); p public.profiles; previous public.player_bag_upgrades; gold_cost integer:=0; brilliant_cost integer:=0; expiry timestamptz;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 CASE _capacity WHEN 34 THEN gold_cost:=50000; WHEN 50 THEN gold_cost:=100000; WHEN 150 THEN brilliant_cost:=100; WHEN 200 THEN brilliant_cost:=150; ELSE RAISE EXCEPTION 'Yanlış çanta tutumu'; END CASE;
 SELECT * INTO p FROM profiles WHERE id=uid FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
 SELECT * INTO previous FROM player_bag_upgrades WHERE user_id=uid;
 IF previous.expires_at>now() AND previous.capacity>_capacity THEN RAISE EXCEPTION 'Aktiv çantanı kiçiltmək olmaz'; END IF;
 IF p.gold<gold_cost THEN RAISE EXCEPTION 'Qızıl kifayət etmir'; END IF;
 IF p.brilliant<brilliant_cost THEN RAISE EXCEPTION 'Brilliant kifayət etmir'; END IF;
 expiry:=CASE WHEN previous.capacity=_capacity AND previous.expires_at>now() THEN previous.expires_at ELSE now() END + interval '30 days';
 UPDATE profiles SET gold=gold-gold_cost,brilliant=brilliant-brilliant_cost WHERE id=uid;
 INSERT INTO player_bag_upgrades(user_id,capacity,purchased_at,expires_at) VALUES(uid,_capacity,now(),expiry)
 ON CONFLICT(user_id) DO UPDATE SET capacity=excluded.capacity,purchased_at=excluded.purchased_at,expires_at=excluded.expires_at;
 RETURN jsonb_build_object('capacity',_capacity,'count',bag_item_count(uid),'expires_at',expiry,'server_now',floor(extract(epoch FROM now())*1000)::bigint);
END $$;
REVOKE ALL ON FUNCTION public.buy_bag_upgrade(integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.buy_bag_upgrade(integer) TO authenticated,service_role;

DO $patch$
DECLARE r record; f text; target text;
BEGIN
 FOR r IN SELECT p.oid,p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('buy_item','mob_battle_hit','auction_buyout','unequip_item','buy_consumable','zombie_action') AND p.prokind='f' LOOP
  f:=pg_get_functiondef(r.oid);
  target:=CASE r.proname WHEN 'buy_item' THEN 'auth.uid()' WHEN 'mob_battle_hit' THEN 'auth.uid()' WHEN 'auction_buyout' THEN 'uid' WHEN 'unequip_item' THEN 'auth.uid()' WHEN 'buy_consumable' THEN 'p.id' WHEN 'zombie_action' THEN 'uid' END;
  f:=regexp_replace(f,'>=\s*24','>=public.player_bag_capacity('||target||')','g');
  f:=replace(f,'''Çanta doludur (24)''','''Çanta doludur''');
  EXECUTE f;
 END LOOP;
END $patch$;

CREATE OR REPLACE FUNCTION public.guard_bag_capacity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE consumes boolean; vip_reward boolean:=false; swap_equipped boolean:=false;
BEGIN
 IF TG_TABLE_NAME='player_items' THEN
  consumes:=NOT NEW.equipped AND NOT NEW.on_auction AND (TG_OP='INSERT' OR OLD.equipped OR OLD.user_id IS DISTINCT FROM NEW.user_id);
  IF TG_OP='UPDATE' AND OLD.equipped AND NOT NEW.equipped AND OLD.user_id=NEW.user_id THEN
   SELECT EXISTS(SELECT 1 FROM player_items chosen JOIN game_items ci ON ci.id=chosen.item_id JOIN game_items old_item ON old_item.id=OLD.item_id WHERE chosen.user_id=NEW.user_id AND chosen.equipped AND chosen.id<>NEW.id AND ci.slot=old_item.slot) INTO swap_equipped;
  END IF;
  IF TG_OP='INSERT' AND NEW.vip_castle_run_id IS NOT NULL THEN
   SELECT EXISTS(SELECT 1 FROM public.vip_castle_runs r WHERE r.id=NEW.vip_castle_run_id AND r.user_id=NEW.user_id AND r.user_id=auth.uid() AND r.claimed_at IS NULL AND r.finishes_at<=now() AND coalesce(current_setting('app.vip_castle_reward',true),'')=r.id::text) INTO vip_reward;
   IF NOT vip_reward THEN RAISE EXCEPTION 'VIP mükafatı təsdiqlənməyib'; END IF;
  END IF;
 ELSE consumes:=NEW.kind='stone' AND NOT NEW.on_auction AND (TG_OP='INSERT' OR OLD.user_id IS DISTINCT FROM NEW.user_id OR OLD.kind IS DISTINCT FROM NEW.kind); END IF;
 IF consumes THEN
  PERFORM 1 FROM public.profiles WHERE id=NEW.user_id FOR UPDATE;
  IF NOT vip_reward AND NOT swap_equipped AND public.bag_item_count(NEW.user_id)>=public.player_bag_capacity(NEW.user_id) THEN RAISE EXCEPTION 'Çanta doludur'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_bag_capacity() FROM PUBLIC,anon,authenticated;