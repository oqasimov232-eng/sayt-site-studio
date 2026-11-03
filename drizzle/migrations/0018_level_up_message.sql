CREATE OR REPLACE FUNCTION public.apply_level_up(_uid uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE lvl integer; ex integer; old_lvl integer; nick text;
BEGIN
  SELECT level, exp, login INTO old_lvl, ex, nick FROM public.profiles WHERE id = _uid FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  lvl := public.experience_level(ex);
  IF lvl > old_lvl THEN
    UPDATE public.profiles SET level = lvl WHERE id = _uid;
    INSERT INTO public.system_messages(user_id, body) VALUES (_uid, 'Təbriklər, ' || nick || '! Siz ' || lvl || ' səviyyəyə keçdiniz!');
  END IF;
  RETURN greatest(lvl, old_lvl);
END $$;
REVOKE ALL ON FUNCTION public.apply_level_up(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_level_up(uuid) TO service_role;