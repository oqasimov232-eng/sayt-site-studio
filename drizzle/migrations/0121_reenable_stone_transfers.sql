REVOKE INSERT, UPDATE, DELETE ON public.item_transfers FROM anon, authenticated;
CREATE OR REPLACE FUNCTION public.stone_transfer_send(_target uuid,_catalog uuid,_quantity integer,_price integer DEFAULT 0) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); ids uuid[]; stone public.game_consumables;
BEGIN
 PERFORM public.assert_game_access();
 IF me IS NULL THEN RAISE EXCEPTION 'Daxil olun'; END IF;
 IF _target IS NULL OR _target=me OR NOT EXISTS(SELECT 1 FROM profiles WHERE id=_target) THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
 IF _quantity IS NULL OR _quantity<1 OR _quantity>10000 THEN RAISE EXCEPTION 'Say düzgün deyil'; END IF;
 IF _price IS NULL OR _price<0 OR _price>1000000000 THEN RAISE EXCEPTION 'Qiymət düzgün deyil'; END IF;
 PERFORM public.item_transfer_action('refresh');
 PERFORM 1 FROM profiles WHERE id=me FOR UPDATE;
 IF EXISTS(SELECT 1 FROM item_transfers WHERE sender_id=me AND status='pending') THEN RAISE EXCEPTION 'Əvvəlki göndərişin cavabını gözləyin'; END IF;
 SELECT * INTO stone FROM game_consumables WHERE id=_catalog AND kind='stone';
 IF stone.id IS NULL THEN RAISE EXCEPTION 'Almaz tapılmadı'; END IF;
 SELECT array_agg(s.id) INTO ids FROM (SELECT id FROM player_consumables WHERE user_id=me AND consumable_id=_catalog AND kind='stone' AND NOT on_auction ORDER BY id LIMIT _quantity FOR UPDATE) s;
 IF coalesce(cardinality(ids),0)<>_quantity THEN RAISE EXCEPTION 'Çantanızda bu qədər almaz yoxdur'; END IF;
 PERFORM set_config('app.auction','1',true);
 UPDATE player_consumables SET on_auction=true WHERE id=ANY(ids) AND user_id=me;
 INSERT INTO item_transfers(sender_id,recipient_id,owned_id,owned_ids,kind,quantity,name,icon_url,rarity,price) VALUES(me,_target,ids[1],ids,'stone',_quantity,stone.name,stone.icon_url,'normal',_price);
END $$;
REVOKE ALL ON FUNCTION public.stone_transfer_send(uuid,uuid,integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.stone_transfer_send(uuid,uuid,integer,integer) TO authenticated;