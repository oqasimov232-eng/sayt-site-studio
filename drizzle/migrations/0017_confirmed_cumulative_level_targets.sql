CREATE OR REPLACE FUNCTION public.experience_level(_exp integer) RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public' AS $$
DECLARE lvl integer := 1;
BEGIN
 IF _exp < 512 THEN RETURN 1; END IF;
 lvl := 2;
 WHILE _exp::numeric >= 512::numeric * power(2::numeric, lvl) LOOP
  lvl := lvl + 1;
 END LOOP;
 RETURN lvl;
END $$;
COMMENT ON TABLE public.profiles IS 'Player state is read-only for players. EXP accumulates: L2=512, L3=2048, L4=4096, L5=8192; later thresholds double. apply_level_up runs after battle rewards.';