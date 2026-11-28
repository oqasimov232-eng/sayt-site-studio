ALTER TABLE public.player_items ADD COLUMN sell_percent integer;
DO $backfill$
BEGIN
 PERFORM set_config('app.auction','1',true);
 UPDATE public.player_items SET sell_percent=CASE rarity WHEN 'blue' THEN 55+floor(random()*11)::integer WHEN 'green' THEN 65+floor(random()*11)::integer ELSE 50 END;
END $backfill$;
ALTER TABLE public.player_items ALTER COLUMN sell_percent SET NOT NULL;
ALTER TABLE public.player_items ADD CONSTRAINT player_items_sale_rate_range CHECK ((rarity='blue' AND sell_percent BETWEEN 55 AND 65) OR (rarity='green' AND sell_percent BETWEEN 65 AND 75) OR (rarity NOT IN ('blue','green') AND sell_percent=50));
CREATE OR REPLACE FUNCTION public.assign_item_sale_rate() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $function$
BEGIN
 IF TG_OP='INSERT' THEN
  NEW.sell_percent:=CASE NEW.rarity WHEN 'blue' THEN 55+floor(random()*11)::integer WHEN 'green' THEN 65+floor(random()*11)::integer ELSE 50 END;
 ELSE NEW.sell_percent:=OLD.sell_percent;
 END IF;
 RETURN NEW;
END $function$;
CREATE TRIGGER assign_item_sale_rate BEFORE INSERT OR UPDATE OF sell_percent ON public.player_items FOR EACH ROW EXECUTE FUNCTION public.assign_item_sale_rate();
CREATE OR REPLACE FUNCTION public.sell_item(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE paid integer; rate integer;
BEGIN
 PERFORM public.assert_game_access();
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 DELETE FROM public.player_items WHERE id=_id AND user_id=auth.uid() AND NOT equipped AND NOT on_auction RETURNING price_paid,sell_percent INTO paid,rate;
 IF NOT FOUND THEN RAISE EXCEPTION 'Eşya satıla bilmədi'; END IF;
 UPDATE public.profiles SET gold=gold+(paid::bigint*rate/100)::integer WHERE id=auth.uid();
END $function$;
DO $patch$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.chat_item_references(uuid[],bigint)'::regprocedure) INTO definition;
 IF position('p.item_no=t.no AND p.user_id=t.user_id' IN definition)=0 THEN RAISE EXCEPTION 'Əşya keçidi funksiyasının quruluşu dəyişib'; END IF;
 definition:=replace(definition,'p.item_no=t.no AND p.user_id=t.user_id JOIN public.game_items', 'p.item_no=t.no AND (p.user_id=t.user_id OR EXISTS(SELECT 1 FROM public.item_transfers tr WHERE tr.kind=''item'' AND tr.owned_id=p.id AND tr.sender_id=t.user_id AND tr.status=''accepted'') OR EXISTS(SELECT 1 FROM public.auction_lots al WHERE al.kind=''item'' AND al.owned_id=p.id AND al.seller_id=t.user_id AND al.status=''sold'')) JOIN public.game_items');
 definition:=replace(definition,'p.item_no=t.no AND p.user_id=t.user_id JOIN public.game_consumables', 'p.item_no=t.no AND (p.user_id=t.user_id OR EXISTS(SELECT 1 FROM public.item_transfers tr WHERE tr.kind IN (''stone'',''potion'') AND (tr.owned_id=p.id OR p.id=ANY(tr.owned_ids)) AND tr.sender_id=t.user_id AND tr.status=''accepted'') OR EXISTS(SELECT 1 FROM public.auction_lots al WHERE al.kind IN (''stone'',''potion'') AND al.owned_id=p.id AND al.seller_id=t.user_id AND al.status=''sold'')) JOIN public.game_consumables');
 EXECUTE definition;
END $patch$;