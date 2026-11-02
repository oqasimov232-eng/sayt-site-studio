ALTER TABLE public.player_items ADD COLUMN IF NOT EXISTS bound_to uuid;
UPDATE public.player_items SET bound_to = user_id WHERE equipped AND bound_to IS NULL;
CREATE OR REPLACE FUNCTION public.equip_item(_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE s text; ilvl int; plvl int;
BEGIN
  SELECT gi.slot, gi.level INTO s, ilvl FROM public.player_items pi JOIN public.game_items gi ON gi.id = pi.item_id WHERE pi.id = _id AND pi.user_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Eşya tapılmadı'; END IF;
  SELECT level INTO plvl FROM public.profiles WHERE id = auth.uid();
  IF ilvl > plvl + 1 THEN RAISE EXCEPTION 'Mərhələniz kifayət etmir'; END IF;
  UPDATE public.player_items pi SET equipped = false FROM public.game_items gi WHERE gi.id = pi.item_id AND pi.user_id = auth.uid() AND pi.equipped AND gi.slot = s;
  UPDATE public.player_items SET equipped = true, bound_to = coalesce(bound_to, auth.uid()) WHERE id = _id AND user_id = auth.uid();
END $function$;
CREATE OR REPLACE FUNCTION public.sell_item(_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE paid int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
  PERFORM 1 FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  DELETE FROM public.player_items WHERE id = _id AND user_id = auth.uid() AND NOT equipped RETURNING price_paid INTO paid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Eşya satıla bilmədi'; END IF;
  UPDATE public.profiles SET gold = gold + paid / 2 WHERE id = auth.uid();
END $function$;