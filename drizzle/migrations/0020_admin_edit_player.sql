CREATE OR REPLACE FUNCTION public.admin_set_player(_login text, _gold integer, _brilliant integer, _exp integer, _level integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Yalnız administrator'; END IF;
  IF _gold < 0 OR _brilliant < 0 OR _exp < 0 OR _level < 1 OR _level > 100 THEN RAISE EXCEPTION 'Dəyər düzgün deyil'; END IF;
  UPDATE public.profiles SET gold=_gold, brilliant=_brilliant, exp=_exp, level=_level WHERE lower(login)=lower(trim(_login));
  IF NOT FOUND THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.admin_set_player(text,integer,integer,integer,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_player(text,integer,integer,integer,integer) TO authenticated;