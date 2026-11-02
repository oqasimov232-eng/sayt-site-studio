CREATE OR REPLACE FUNCTION public.admin_grant_gold(_login text, _amount integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE g int;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Yalnız administrator'; END IF;
  IF _amount IS NULL OR _amount < 1 OR _amount > 10000000 THEN RAISE EXCEPTION 'Məbləğ düzgün deyil'; END IF;
  UPDATE public.profiles SET gold = gold + _amount WHERE lower(login) = lower(trim(_login)) RETURNING gold INTO g;
  IF g IS NULL THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
  RETURN g;
END $$;
REVOKE ALL ON FUNCTION public.admin_grant_gold(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_grant_gold(text, integer) TO authenticated;