CREATE OR REPLACE FUNCTION public.level_bonus_total(_lvl integer) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT CASE WHEN _lvl<=1 THEN 0 WHEN _lvl=2 THEN 10 ELSE (30 + (_lvl-3)*35 + 15::bigint*(_lvl-3)*(_lvl-4)/2 - (290*least(8,greatest(0,_lvl-6))/8))::integer END $$;
CREATE OR REPLACE FUNCTION public.unequip_item(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
PERFORM 1 FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
IF NOT EXISTS(SELECT 1 FROM public.player_items WHERE id=_id AND user_id=auth.uid()) THEN RAISE EXCEPTION 'Əşya tapılmadı'; END IF;
IF EXISTS(SELECT 1 FROM public.player_items WHERE id=_id AND user_id=auth.uid() AND equipped) AND public.bag_item_count(auth.uid())>=24 THEN RAISE EXCEPTION 'Çanta doludur (24)'; END IF;
UPDATE public.player_items SET equipped=false WHERE id=_id AND user_id=auth.uid(); END $$;
CREATE FUNCTION public.guard_bag_capacity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE consumes boolean; BEGIN
IF TG_TABLE_NAME='player_items' THEN consumes:=NOT NEW.equipped AND (TG_OP='INSERT' OR OLD.equipped OR OLD.user_id IS DISTINCT FROM NEW.user_id);
ELSE consumes:=NEW.kind='stone' AND (TG_OP='INSERT' OR OLD.user_id IS DISTINCT FROM NEW.user_id OR OLD.kind IS DISTINCT FROM NEW.kind); END IF;
IF consumes THEN PERFORM 1 FROM public.profiles WHERE id=NEW.user_id FOR UPDATE; IF public.bag_item_count(NEW.user_id)>=24 THEN RAISE EXCEPTION 'Çanta doludur (24)'; END IF; END IF; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.guard_bag_capacity() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER player_items_capacity BEFORE INSERT OR UPDATE ON public.player_items FOR EACH ROW EXECUTE FUNCTION public.guard_bag_capacity();
CREATE TRIGGER player_consumables_capacity BEFORE INSERT OR UPDATE ON public.player_consumables FOR EACH ROW EXECUTE FUNCTION public.guard_bag_capacity();
DO $migration$ DECLARE f text; BEGIN
SELECT pg_get_functiondef('public.mob_battle_hit(uuid,integer,integer)'::regprocedure) INTO f;
f:=replace(f,'SELECT * INTO bt FROM mob_battles WHERE id=_id','PERFORM 1 FROM public.profiles WHERE id=auth.uid() FOR UPDATE;'||E'\n  SELECT * INTO bt FROM mob_battles WHERE id=_id');
EXECUTE f;
SELECT pg_get_functiondef('public.start_mob_battle(uuid)'::regprocedure) INTO f;
f:=replace(f,'SELECT id INTO b FROM mob_battles WHERE user_id=auth.uid()','PERFORM 1 FROM public.profiles WHERE id=auth.uid() FOR UPDATE;'||E'\n  SELECT id INTO b FROM mob_battles WHERE user_id=auth.uid()'); EXECUTE f;
SELECT pg_get_functiondef('public.equip_item(uuid)'::regprocedure) INTO f;
f:=replace(f,'SELECT gi.slot, gi.level INTO s, ilvl','PERFORM 1 FROM public.profiles WHERE id=auth.uid() FOR UPDATE;'||E'\n  SELECT gi.slot, gi.level INTO s, ilvl');
-- Remove selected item from bag before moving the former slot item into it.
f:=replace(f,'UPDATE public.player_items pi SET equipped = false FROM public.game_items gi','UPDATE public.player_items SET equipped = true, bound_to = coalesce(bound_to, auth.uid()) WHERE id = _id AND user_id = auth.uid();'||E'\n  UPDATE public.player_items pi SET equipped = false FROM public.game_items gi');
f:=replace(f,'AND pi.equipped AND gi.slot = s;','AND pi.equipped AND gi.slot = s AND pi.id <> _id;'); EXECUTE f; END $migration$;