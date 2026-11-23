ALTER TABLE public.item_transfers ADD COLUMN kind text NOT NULL DEFAULT 'item', ADD COLUMN quantity integer NOT NULL DEFAULT 1, ADD COLUMN owned_ids uuid[] NOT NULL DEFAULT '{}';
ALTER TABLE public.item_transfers ADD CONSTRAINT transfer_kind_valid CHECK (kind IN ('item','stone')), ADD CONSTRAINT transfer_quantity_valid CHECK (quantity > 0 AND (kind='item' OR cardinality(owned_ids)=quantity));

CREATE OR REPLACE FUNCTION public.dragon_pending_rewards() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); result jsonb;
BEGIN
 PERFORM public.assert_game_access();
 IF uid IS NULL THEN RAISE EXCEPTION 'Daxil olun'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC),'[]'::jsonb) INTO result FROM (
 SELECT g.id,g.name,g.hp,g.created_at,m.damage,
 coalesce((SELECT jsonb_agg(jsonb_build_object('box',r.box,'reward_name',r.reward_name,'created_at',r.created_at)) FROM public.dragon_rewards r WHERE r.group_id=g.id AND r.user_id=uid),'[]'::jsonb) AS rewards
 FROM public.dragon_members m JOIN public.dragon_groups g ON g.id=m.group_id
 WHERE m.user_id=uid AND g.hp=0 AND EXISTS(SELECT 1 FROM generate_series(1,5) b WHERE m.damage>=public.dragon_box_cost(b) AND NOT EXISTS(SELECT 1 FROM public.dragon_rewards r WHERE r.group_id=g.id AND r.user_id=uid AND r.box=b))
 ) q;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.dragon_pending_rewards() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.dragon_pending_rewards() TO authenticated;
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.dragon_read(uuid)'::regprocedure) INTO def;
 IF position('RETURN result ||' in def)=0 THEN RAISE EXCEPTION 'Dragon read anchor missing'; END IF;
 def:=replace(def,'RETURN result ||','RETURN result || jsonb_build_object(''pending_rewards'', public.dragon_pending_rewards()) ||');
 EXECUTE def;
END $$;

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

CREATE OR REPLACE FUNCTION public.item_transfer_close(_t public.item_transfers,_status text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 PERFORM set_config('app.auction','1',true);
 IF _t.kind='stone' THEN
  UPDATE player_consumables SET on_auction=false WHERE id=ANY(_t.owned_ids) AND user_id=_t.sender_id;
 ELSE
  UPDATE player_items SET on_auction=false WHERE id=_t.owned_id;
 END IF;
 IF _t.sender_paid THEN UPDATE profiles SET brilliant=brilliant+10 WHERE id=_t.sender_id; END IF;
 UPDATE item_transfers SET status=_status WHERE id=_t.id;
END $$;
REVOKE ALL ON FUNCTION public.item_transfer_close(public.item_transfers,text) FROM PUBLIC,anon,authenticated;
DO $$ DECLARE def text; anchor text:='UPDATE public.player_items SET user_id=me, on_auction=false, equipped=false, bound_to=NULL, bagged_at=now() WHERE id=t.owned_id;'; BEGIN
 SELECT pg_get_functiondef('public.item_transfer_action(text,uuid,uuid,uuid,integer,boolean)'::regprocedure) INTO def;
 IF position(anchor in def)=0 THEN RAISE EXCEPTION 'Transfer anchor missing'; END IF;
 def:=replace(def,anchor,'IF t.kind=''stone'' THEN
 IF (SELECT count(*) FROM public.player_consumables WHERE id=ANY(t.owned_ids) AND user_id=t.sender_id AND on_auction AND kind=''stone'')<>t.quantity THEN RAISE EXCEPTION ''Almaz təklifi qüvvədə deyil''; END IF;
 UPDATE public.player_consumables SET user_id=me,on_auction=false WHERE id=ANY(t.owned_ids) AND user_id=t.sender_id;
 ELSE ' || anchor || ' END IF;');
 def:=replace(def,'IF me IS NULL THEN','PERFORM public.assert_game_access(); IF me IS NULL THEN');
 EXECUTE def;
END $$;