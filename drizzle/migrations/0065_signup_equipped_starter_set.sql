CREATE OR REPLACE FUNCTION public.equip_signup_starter_items()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE granted integer;
BEGIN
  IF NEW.level <> 1 THEN RETURN NEW; END IF;
  INSERT INTO public.player_items(user_id,item_id,equipped,bound_to,price_paid,rarity)
  SELECT NEW.id, selected.id, true, NEW.id, 0, 'normal'
  FROM (
    SELECT DISTINCT ON (slot) id,slot
    FROM public.game_items
    WHERE level=1 AND in_shop
      AND slot IN ('helmet','armor','sword','amulet','ring','belt','gloves','boots')
    ORDER BY slot,price_gold,id
  ) selected;
  GET DIAGNOSTICS granted = ROW_COUNT;
  IF granted <> 8 THEN
    RAISE EXCEPTION 'Başlanğıc dəsti üçün dükanda 1-ci səviyyənin bütün 8 əşyası olmalıdır';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.equip_signup_starter_items() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER profiles_signup_starter_items
AFTER INSERT ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.equip_signup_starter_items();
COMMENT ON FUNCTION public.equip_signup_starter_items() IS 'Signup-only equipped starter set from actual level-one shop templates; no currency debit and no repeat API claim.';