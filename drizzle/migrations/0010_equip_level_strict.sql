CREATE OR REPLACE FUNCTION public.equip_item(_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE s text; ilvl int; plvl int;
BEGIN
  SELECT gi.slot, gi.level INTO s, ilvl FROM public.player_items pi JOIN public.game_items gi ON gi.id = pi.item_id WHERE pi.id = _id AND pi.user_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Eşya tapılmadı'; END IF;
  SELECT level INTO plvl FROM public.profiles WHERE id = auth.uid();
  IF ilvl > plvl THEN RAISE EXCEPTION 'Mərhələniz kifayət etmir'; END IF;
  UPDATE public.player_items pi SET equipped = false FROM public.game_items gi WHERE gi.id = pi.item_id AND pi.user_id = auth.uid() AND pi.equipped AND gi.slot = s;
  UPDATE public.player_items SET equipped = true, bound_to = coalesce(bound_to, auth.uid()) WHERE id = _id AND user_id = auth.uid();
END $function$;