
ALTER TABLE public.player_items ADD COLUMN IF NOT EXISTS on_auction boolean NOT NULL DEFAULT false;
ALTER TABLE public.player_consumables ADD COLUMN IF NOT EXISTS on_auction boolean NOT NULL DEFAULT false;

CREATE TABLE public.auction_lots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lot_no bigserial NOT NULL,
  seller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('item','stone','potion')),
  owned_id uuid NOT NULL,
  ref_id uuid NOT NULL,
  name text NOT NULL,
  icon_url text NOT NULL DEFAULT '',
  category text NOT NULL,
  rarity text NOT NULL DEFAULT 'normal',
  enhancement_pct integer NOT NULL DEFAULT 0,
  enhancement_count integer NOT NULL DEFAULT 0,
  min_price integer NOT NULL CHECK (min_price >= 0),
  max_price integer NOT NULL CHECK (max_price > 0),
  bid integer NOT NULL DEFAULT 0,
  bidder_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','sold','expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX auction_lots_active ON public.auction_lots(status, expires_at);
ALTER TABLE public.auction_lots ENABLE ROW LEVEL SECURITY;
CREATE POLICY auction_read ON public.auction_lots FOR SELECT TO authenticated USING (true);
GRANT SELECT ON public.auction_lots TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_auction_lock() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF OLD.on_auction AND coalesce(current_setting('app.auction', true),'') <> '1' THEN RAISE EXCEPTION 'Bu eşya auksiondadır'; END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
CREATE TRIGGER player_items_auction_lock BEFORE UPDATE OR DELETE ON public.player_items FOR EACH ROW EXECUTE FUNCTION public.guard_auction_lock();
CREATE TRIGGER player_consumables_auction_lock BEFORE UPDATE OR DELETE ON public.player_consumables FOR EACH ROW EXECUTE FUNCTION public.guard_auction_lock();

CREATE OR REPLACE FUNCTION public.auction_settle_lot(_lot uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE l public.auction_lots; seller text; buyer text;
BEGIN
  SELECT * INTO l FROM public.auction_lots WHERE id=_lot AND status='active' FOR UPDATE;
  IF l.id IS NULL THEN RETURN; END IF;
  PERFORM set_config('app.auction','1',true);
  SELECT login INTO seller FROM public.profiles WHERE id=l.seller_id;
  IF l.bidder_id IS NOT NULL THEN
    SELECT login INTO buyer FROM public.profiles WHERE id=l.bidder_id;
    BEGIN
      IF l.kind='item' THEN UPDATE public.player_items SET user_id=l.bidder_id, on_auction=false, equipped=false WHERE id=l.owned_id;
      ELSE UPDATE public.player_consumables SET user_id=l.bidder_id, on_auction=false WHERE id=l.owned_id; END IF;
      UPDATE public.profiles SET gold=gold+l.bid WHERE id=l.seller_id;
      UPDATE public.auction_lots SET status='sold' WHERE id=l.id;
      INSERT INTO public.system_messages(user_id,body) VALUES
        (l.seller_id, seller||', siz "'||l.name||'" eşyasını auksionda '||buyer||' oyunçusuna '||l.bid||' qızıla satdınız.'),
        (l.bidder_id, buyer||', siz "'||l.name||'" eşyasını auksionda '||seller||' oyunçusundan '||l.bid||' qızıla aldınız.');
      RETURN;
    EXCEPTION WHEN others THEN
      UPDATE public.profiles SET gold=gold+l.bid WHERE id=l.bidder_id;
      INSERT INTO public.system_messages(user_id,body) VALUES (l.bidder_id, buyer||', çantanız dolu olduğu üçün "'||l.name||'" eşyası verilmədi, '||l.bid||' qızıl geri qaytarıldı.');
    END;
  END IF;
  IF l.kind='item' THEN UPDATE public.player_items SET on_auction=false WHERE id=l.owned_id;
  ELSE UPDATE public.player_consumables SET on_auction=false WHERE id=l.owned_id; END IF;
  UPDATE public.auction_lots SET status='expired' WHERE id=l.id;
  INSERT INTO public.system_messages(user_id,body) VALUES (l.seller_id, seller||', "'||l.name||'" eşyası auksionda satılmadı və çantanıza qaytarıldı.');
END $$;
REVOKE ALL ON FUNCTION public.auction_settle_lot(uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.auction_settle_expired() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; BEGIN
  FOR r IN SELECT id FROM public.auction_lots WHERE status='active' AND expires_at<=now() LIMIT 50 LOOP PERFORM public.auction_settle_lot(r.id); END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION public.auction_settle_expired() TO authenticated;

CREATE OR REPLACE FUNCTION public.auction_list(_kind text, _owned uuid, _min integer, _max integer, _hours integer) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); nick text; lot uuid; pi record; pc record;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
  IF _hours NOT IN (3,6,12,24,48) THEN RAISE EXCEPTION 'Müddət yanlışdır'; END IF;
  IF _min IS NULL OR _max IS NULL OR _min < 1 OR _max < _min THEN RAISE EXCEPTION 'Min və Max qiyməti düzgün yazın (Max ≥ Min)'; END IF;
  IF _max > 100000000 THEN RAISE EXCEPTION 'Qiymət çox böyükdür'; END IF;
  SELECT login INTO nick FROM public.profiles WHERE id=uid FOR UPDATE;
  PERFORM set_config('app.auction','1',true);
  IF _kind='item' THEN
    SELECT p.*, g.name gname, g.icon_url gicon, g.slot gslot INTO pi FROM public.player_items p JOIN public.game_items g ON g.id=p.item_id WHERE p.id=_owned AND p.user_id=uid FOR UPDATE OF p;
    IF pi.id IS NULL THEN RAISE EXCEPTION 'Eşya tapılmadı'; END IF;
    IF pi.equipped THEN RAISE EXCEPTION 'Geynilmiş əşyaları auksiona qoymaq olmaz'; END IF;
    IF pi.on_auction THEN RAISE EXCEPTION 'Bu eşya artıq auksiondadır'; END IF;
    UPDATE public.player_items SET on_auction=true WHERE id=pi.id;
    INSERT INTO public.auction_lots(seller_id,kind,owned_id,ref_id,name,icon_url,category,rarity,enhancement_pct,enhancement_count,min_price,max_price,expires_at)
      VALUES(uid,'item',pi.id,pi.item_id,pi.gname,pi.gicon,pi.gslot,pi.rarity,pi.enhancement_pct,pi.enhancement_count,_min,_max,now()+make_interval(hours=>_hours)) RETURNING id INTO lot;
    INSERT INTO public.system_messages(user_id,body) VALUES(uid, nick||', siz "'||pi.gname||'" eşyasını auksiona çıxartdınız.');
  ELSIF _kind='consumable' THEN
    SELECT p.*, g.name gname, g.icon_url gicon INTO pc FROM public.player_consumables p JOIN public.game_consumables g ON g.id=p.consumable_id WHERE p.id=_owned AND p.user_id=uid FOR UPDATE OF p;
    IF pc.id IS NULL THEN RAISE EXCEPTION 'Eşya tapılmadı'; END IF;
    IF pc.on_auction THEN RAISE EXCEPTION 'Bu eşya artıq auksiondadır'; END IF;
    UPDATE public.player_consumables SET on_auction=true WHERE id=pc.id;
    INSERT INTO public.auction_lots(seller_id,kind,owned_id,ref_id,name,icon_url,category,min_price,max_price,expires_at)
      VALUES(uid,pc.kind,pc.id,pc.consumable_id,pc.gname,pc.gicon,pc.kind,_min,_max,now()+make_interval(hours=>_hours)) RETURNING id INTO lot;
    INSERT INTO public.system_messages(user_id,body) VALUES(uid, nick||', siz "'||pc.gname||'" eşyasını auksiona çıxartdınız.');
  ELSE RAISE EXCEPTION 'Növ yanlışdır'; END IF;
  RETURN lot;
END $$;
GRANT EXECUTE ON FUNCTION public.auction_list(text,uuid,integer,integer,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.auction_bid(_lot uuid, _amount integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); l public.auction_lots; g int;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
  SELECT * INTO l FROM public.auction_lots WHERE id=_lot FOR UPDATE;
  IF l.id IS NULL OR l.status<>'active' OR l.expires_at<=now() THEN RAISE EXCEPTION 'Auksion bitib'; END IF;
  IF l.seller_id=uid THEN RAISE EXCEPTION 'Öz eşyanıza təklif verə bilməzsiz'; END IF;
  IF _amount IS NULL OR _amount < l.min_price OR _amount <= l.bid THEN RAISE EXCEPTION 'Təklif cari qiymətdən böyük olmalıdır'; END IF;
  IF _amount >= l.max_price THEN RAISE EXCEPTION 'Max qiymətə dərhal ala bilərsiz'; END IF;
  SELECT gold INTO g FROM public.profiles WHERE id=uid FOR UPDATE;
  IF g < _amount THEN RAISE EXCEPTION 'Qızıl kifayət etmir'; END IF;
  IF l.bidder_id IS NOT NULL THEN
    UPDATE public.profiles SET gold=gold+l.bid WHERE id=l.bidder_id;
    INSERT INTO public.system_messages(user_id,body) VALUES(l.bidder_id, '"'||l.name||'" eşyasına daha yüksək təklif verildi, '||l.bid||' qızıl geri qaytarıldı.');
  END IF;
  UPDATE public.profiles SET gold=gold-_amount WHERE id=uid;
  UPDATE public.auction_lots SET bid=_amount, bidder_id=uid WHERE id=l.id;
END $$;
GRANT EXECUTE ON FUNCTION public.auction_bid(uuid,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.auction_buyout(_lot uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); l public.auction_lots; g int;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
  SELECT * INTO l FROM public.auction_lots WHERE id=_lot FOR UPDATE;
  IF l.id IS NULL OR l.status<>'active' OR l.expires_at<=now() THEN RAISE EXCEPTION 'Auksion bitib'; END IF;
  IF l.seller_id=uid THEN RAISE EXCEPTION 'Öz eşyanızı ala bilməzsiz'; END IF;
  IF l.kind IN ('item','stone') AND public.bag_item_count(uid)>=24 THEN RAISE EXCEPTION 'Çanta doludur (24)'; END IF;
  SELECT gold INTO g FROM public.profiles WHERE id=uid FOR UPDATE;
  IF g < l.max_price THEN RAISE EXCEPTION 'Qızıl kifayət etmir'; END IF;
  IF l.bidder_id IS NOT NULL THEN
    UPDATE public.profiles SET gold=gold+l.bid WHERE id=l.bidder_id;
    INSERT INTO public.system_messages(user_id,body) VALUES(l.bidder_id, '"'||l.name||'" eşyası başqa oyunçu tərəfindən alındı, '||l.bid||' qızıl geri qaytarıldı.');
  END IF;
  UPDATE public.profiles SET gold=gold-l.max_price WHERE id=uid;
  UPDATE public.auction_lots SET bid=l.max_price, bidder_id=uid WHERE id=l.id;
  PERFORM public.auction_settle_lot(l.id);
END $$;
GRANT EXECUTE ON FUNCTION public.auction_buyout(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.buy_consumable(_id uuid)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE p public.profiles; c public.game_consumables; owned uuid; BEGIN
SELECT * INTO p FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
IF p.id IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
SELECT * INTO c FROM public.game_consumables WHERE id=_id AND in_shop FOR SHARE;
IF c.id IS NULL THEN RAISE EXCEPTION 'Məhsul tapılmadı'; END IF;
IF p.brilliant<c.price_brilliant THEN RAISE EXCEPTION 'Brilliant kifayət etmir'; END IF;
IF c.kind='stone' AND public.bag_item_count(p.id)>=24 THEN RAISE EXCEPTION 'Çanta doludur (24)'; END IF;
UPDATE public.profiles SET brilliant=brilliant-c.price_brilliant WHERE id=p.id;
INSERT INTO public.player_consumables(user_id,consumable_id,kind,price_paid) VALUES(p.id,c.id,c.kind,c.price_brilliant) RETURNING id INTO owned;
INSERT INTO public.system_messages(user_id,body) VALUES(p.id, p.login||', siz "'||c.name||'" '||CASE WHEN c.kind='stone' THEN 'almazını' ELSE 'məcununu' END||' '||c.price_brilliant||' Brilliant-a aldınız.');
RETURN owned; END $function$;
