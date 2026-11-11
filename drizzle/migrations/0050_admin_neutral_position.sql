CREATE OR REPLACE FUNCTION public.admin_set_position(_side text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Yalnız administrator'; END IF;
  IF _side IS NULL OR _side NOT IN ('insan','vampir','neytral') THEN RAISE EXCEPTION 'Mövqe düzgün deyil'; END IF;
  UPDATE public.profiles SET side = _side WHERE id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.admin_set_position(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_position(text) TO authenticated;
CREATE OR REPLACE FUNCTION public.guard_neutral_position()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.side = 'neytral') OR (TG_OP = 'UPDATE' AND NEW.side IS DISTINCT FROM OLD.side AND (NEW.side = 'neytral' OR OLD.side = 'neytral')) THEN
    IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') OR NOT public.has_role(NEW.id, 'admin') THEN RAISE EXCEPTION 'Neytral mövqe yalnız administrator üçündür'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER profiles_neutral_position BEFORE INSERT OR UPDATE OF side ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_neutral_position();