ALTER TABLE public.player_items ADD COLUMN finder_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.mob_battles ADD COLUMN drop_owned_item uuid;
COMMENT ON COLUMN public.player_items.finder_id IS 'Original mob-drop finder; NULL denotes central-shop origin. Preserved when ownership changes.';
UPDATE public.player_items SET finder_id = user_id WHERE rarity IN ('blue', 'green');
CREATE FUNCTION public.set_item_finder() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.rarity IN ('blue', 'green') THEN NEW.finder_id := NEW.user_id; ELSE NEW.finder_id := NULL; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.set_item_finder() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER player_items_set_finder BEFORE INSERT ON public.player_items FOR EACH ROW EXECUTE FUNCTION public.set_item_finder();
DO $$
DECLARE original text; updated text;
BEGIN
  SELECT pg_get_functiondef('public.mob_battle_hit(uuid,integer,integer)'::regprocedure) INTO original;
  updated := replace(original, 'it game_items; rar text; cnt int;', 'it game_items; rar text; cnt int; owned_id uuid;');
  updated := replace(updated, 'INSERT INTO player_items(user_id,item_id,price_paid,rarity,stats) VALUES(auth.uid(), it.id, it.price_gold, rar, public.roll_item_stats(it, rar));', 'INSERT INTO player_items(user_id,item_id,price_paid,rarity,stats) VALUES(auth.uid(), it.id, it.price_gold, rar, public.roll_item_stats(it, rar)) RETURNING id INTO owned_id;');
  updated := replace(updated, 'SET drop_item=it.id, drop_rarity=rar WHERE id=_id;', 'SET drop_item=it.id, drop_rarity=rar, drop_owned_item=owned_id WHERE id=_id;');
  IF updated = original OR position('RETURNING id INTO owned_id' in updated) = 0 OR position('drop_owned_item=owned_id' in updated) = 0 THEN RAISE EXCEPTION 'Unexpected battle function shape'; END IF;
  EXECUTE updated;
END;
$$;
UPDATE public.mob_battles b SET drop_owned_item = (
  SELECT min(pi.id::text)::uuid FROM public.player_items pi
  WHERE pi.finder_id=b.user_id AND pi.item_id=b.drop_item AND pi.rarity=b.drop_rarity
    AND pi.created_at >= b.created_at
    AND NOT EXISTS (SELECT 1 FROM public.mob_battles later WHERE later.user_id=b.user_id AND later.created_at > b.created_at AND later.created_at <= pi.created_at)
  HAVING count(*)=1
) WHERE b.drop_item IS NOT NULL;