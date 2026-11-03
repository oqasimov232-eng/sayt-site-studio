CREATE OR REPLACE FUNCTION public.experience_level(_exp integer) RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public' AS $$
DECLARE lvl integer := 1;
BEGIN
  WHILE _exp::numeric >= 512::numeric * power(2::numeric, lvl - 1) LOOP
    lvl := lvl + 1;
  END LOOP;
  RETURN lvl;
END $$;
REVOKE ALL ON FUNCTION public.experience_level(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.experience_level(integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.apply_level_up(_uid uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE lvl integer; ex integer; old_lvl integer;
BEGIN
  SELECT level, exp INTO old_lvl, ex FROM public.profiles WHERE id = _uid FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  lvl := public.experience_level(ex);
  IF lvl > old_lvl THEN UPDATE public.profiles SET level = lvl WHERE id = _uid; END IF;
  RETURN greatest(lvl, old_lvl);
END $$;
REVOKE ALL ON FUNCTION public.apply_level_up(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_level_up(uuid) TO service_role;
COMMENT ON TABLE public.profiles IS 'Player state is read-only for players. Experience accumulates; reaching level L (L>=2) requires 512 * 2^(L-2) total EXP. apply_level_up runs after battle rewards.';