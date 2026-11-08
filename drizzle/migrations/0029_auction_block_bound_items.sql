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
    IF pi.bound_to IS NOT NULL THEN RAISE EXCEPTION 'Məxsusluğu olan əşyanı auksiona qoymaq olmaz'; END IF;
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