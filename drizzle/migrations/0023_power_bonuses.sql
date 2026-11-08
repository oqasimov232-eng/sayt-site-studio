ALTER TABLE public.profiles ADD COLUMN bonus_spent integer NOT NULL DEFAULT 0, ADD COLUMN format_count integer NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ALTER COLUMN damage_min SET DEFAULT 6, ALTER COLUMN damage_max SET DEFAULT 7, ALTER COLUMN hp SET DEFAULT 50, ALTER COLUMN defense SET DEFAULT 3, ALTER COLUMN crit SET DEFAULT 20, ALTER COLUMN anti_crit SET DEFAULT 20, ALTER COLUMN dodge SET DEFAULT 20, ALTER COLUMN anti_dodge SET DEFAULT 20;
UPDATE public.profiles SET damage_min=6, damage_max=7, hp=50, defense=3, crit=20, anti_crit=20, dodge=20, anti_dodge=20, bonus_spent=0 WHERE bonus_spent = 0;

CREATE OR REPLACE FUNCTION public.level_bonus_total(_lvl integer) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$ SELECT CASE WHEN _lvl <= 1 THEN 0 WHEN _lvl = 2 THEN 10 WHEN _lvl = 3 THEN 20 ELSE 35 + 15*(_lvl-4) END $$;

CREATE OR REPLACE FUNCTION public.allocate_bonus(_stat text, _n integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ DECLARE p public.profiles; BEGIN
  SELECT * INTO p FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
  IF p.id IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
  IF _n IS NULL OR _n < 1 OR _n > 1000 THEN RAISE EXCEPTION 'Say düzgün deyil'; END IF;
  IF public.level_bonus_total(p.level) - p.bonus_spent < _n THEN RAISE EXCEPTION 'Kifayət qədər bonus xalı yoxdur'; END IF;
  CASE _stat
    WHEN 'zerbe' THEN UPDATE public.profiles SET damage_min=damage_min+_n, damage_max=damage_max+_n, defense=defense+_n, bonus_spent=bonus_spent+_n WHERE id=p.id;
    WHEN 'can' THEN UPDATE public.profiles SET hp=hp+2*_n, bonus_spent=bonus_spent+_n WHERE id=p.id;
    WHEN 'krit' THEN UPDATE public.profiles SET crit=crit+_n, anti_crit=anti_crit+_n, bonus_spent=bonus_spent+_n WHERE id=p.id;
    WHEN 'uvorot' THEN UPDATE public.profiles SET dodge=dodge+_n, anti_dodge=anti_dodge+_n, bonus_spent=bonus_spent+_n WHERE id=p.id;
    ELSE RAISE EXCEPTION 'Yanlış parametr';
  END CASE;
END $$;

CREATE OR REPLACE FUNCTION public.format_bonuses() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ DECLARE p public.profiles; BEGIN
  SELECT * INTO p FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
  IF p.id IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
  IF p.level < 5 THEN RAISE EXCEPTION 'Format yalnız 5 səviyyədən sonra mümkündür'; END IF;
  IF EXISTS(SELECT 1 FROM public.player_items WHERE user_id=p.id AND equipped) THEN RAISE EXCEPTION 'Əvvəlcə bütün əşyaları çıxarın'; END IF;
  IF p.format_count > 0 AND p.brilliant < 200 THEN RAISE EXCEPTION 'Format üçün 200 Brilliant lazımdır'; END IF;
  UPDATE public.profiles SET damage_min=6, damage_max=7, hp=50, defense=3, crit=20, anti_crit=20, dodge=20, anti_dodge=20, bonus_spent=0,
    brilliant = brilliant - CASE WHEN p.format_count > 0 THEN 200 ELSE 0 END, format_count=format_count+1 WHERE id=p.id;
END $$;

REVOKE EXECUTE ON FUNCTION public.allocate_bonus(text,integer), public.format_bonuses() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.allocate_bonus(text,integer), public.format_bonuses(), public.level_bonus_total(integer) TO authenticated;