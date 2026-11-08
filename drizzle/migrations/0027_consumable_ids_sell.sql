CREATE SEQUENCE IF NOT EXISTS public.player_consumables_no_seq START 1100000;
ALTER TABLE public.player_consumables ADD COLUMN IF NOT EXISTS item_no bigint NOT NULL DEFAULT nextval('public.player_consumables_no_seq');
CREATE OR REPLACE FUNCTION public.sell_consumable(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
  DELETE FROM public.player_consumables WHERE id = _id AND user_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Əşya tapılmadı'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.sell_consumable(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sell_consumable(uuid) TO authenticated;