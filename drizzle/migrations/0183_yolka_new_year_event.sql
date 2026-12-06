CREATE TABLE public.yolka_players (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  o1 integer NOT NULL DEFAULT 0 CHECK (o1 >= 0),
  o2 integer NOT NULL DEFAULT 0 CHECK (o2 >= 0),
  o3 integer NOT NULL DEFAULT 0 CHECK (o3 >= 0),
  o4 integer NOT NULL DEFAULT 0 CHECK (o4 >= 0),
  o5 integer NOT NULL DEFAULT 0 CHECK (o5 >= 0),
  points integer NOT NULL DEFAULT 0 CHECK (points >= 0),
  points_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.yolka_players TO authenticated;
GRANT ALL ON public.yolka_players TO service_role;
ALTER TABLE public.yolka_players ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read own yolka ornaments" ON public.yolka_players FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE INDEX yolka_players_rank ON public.yolka_players (points DESC, points_at) WHERE points > 0;

CREATE TABLE public.yolka_rewards (
  place integer PRIMARY KEY CHECK (place BETWEEN 1 AND 10),
  user_id uuid NOT NULL UNIQUE,
  points integer NOT NULL,
  exp_bonus integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.yolka_rewards TO authenticated;
GRANT ALL ON public.yolka_rewards TO service_role;
ALTER TABLE public.yolka_rewards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read yolka winners" ON public.yolka_rewards FOR SELECT TO authenticated USING (true);

ALTER TABLE public.mob_battles ADD COLUMN drop_ornament smallint;

CREATE FUNCTION public.yolka_ends_at() RETURNS timestamptz LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT '2026-12-31 23:59:00+04'::timestamptz $$;

CREATE FUNCTION public.yolka_exp_bonus(_level integer) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT floor((CASE WHEN _level + 1 <= 1 THEN 0 WHEN _level + 1 = 2 THEN 512 ELSE 512 * power(2::numeric, _level) END
  - CASE WHEN _level <= 1 THEN 0 WHEN _level = 2 THEN 512 ELSE 512 * power(2::numeric, _level - 1) END) / 10)::integer $$;

CREATE FUNCTION public.yolka_ranked() RETURNS TABLE(user_id uuid, points integer, place bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT y.user_id, y.points, row_number() OVER (ORDER BY y.points DESC, y.points_at, y.user_id)
  FROM public.yolka_players y WHERE y.points > 0 AND NOT public.game_account_blocked(y.user_id) $$;

CREATE FUNCTION public.yolka_mob_drop() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE k integer; ml integer; pl integer;
BEGIN
  IF NOT (OLD.status = 'active' AND NEW.status = 'won') OR now() >= public.yolka_ends_at() OR random() >= 0.2 THEN RETURN NEW; END IF;
  SELECT level INTO ml FROM public.game_mobs WHERE id = NEW.mob_id;
  SELECT level INTO pl FROM public.profiles WHERE id = NEW.user_id;
  IF ml IS NULL OR pl IS NULL OR ml < pl THEN RETURN NEW; END IF;
  k := 1 + floor(random() * 5)::integer;
  INSERT INTO public.yolka_players(user_id, o1, o2, o3, o4, o5)
  VALUES (NEW.user_id, (k = 1)::integer, (k = 2)::integer, (k = 3)::integer, (k = 4)::integer, (k = 5)::integer)
  ON CONFLICT (user_id) DO UPDATE SET o1 = yolka_players.o1 + EXCLUDED.o1, o2 = yolka_players.o2 + EXCLUDED.o2,
    o3 = yolka_players.o3 + EXCLUDED.o3, o4 = yolka_players.o4 + EXCLUDED.o4, o5 = yolka_players.o5 + EXCLUDED.o5;
  NEW.drop_ornament := k;
  RETURN NEW;
END $$;
CREATE TRIGGER zz_yolka_mob_drop BEFORE UPDATE ON public.mob_battles FOR EACH ROW
  WHEN (OLD.status = 'active' AND NEW.status = 'won') EXECUTE FUNCTION public.yolka_mob_drop();

CREATE FUNCTION public.yolka_read() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE me public.yolka_players; my_place bigint;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
  SELECT * INTO me FROM public.yolka_players WHERE user_id = auth.uid();
  SELECT r.place INTO my_place FROM public.yolka_ranked() r WHERE r.user_id = auth.uid();
  RETURN jsonb_build_object(
    'ended', now() >= public.yolka_ends_at(),
    'settled', EXISTS(SELECT 1 FROM public.yolka_rewards),
    'top', coalesce((SELECT jsonb_agg(jsonb_build_object('user_id', p.id, 'login', p.login, 'level', p.level, 'side', p.side, 'vip_until', p.vip_until, 'points', r.points) ORDER BY r.place)
      FROM public.yolka_ranked() r JOIN public.profiles p ON p.id = r.user_id WHERE r.place <= 10), '[]'::jsonb),
    'counts', jsonb_build_array(coalesce(me.o1, 0), coalesce(me.o2, 0), coalesce(me.o3, 0), coalesce(me.o4, 0), coalesce(me.o5, 0)),
    'points', coalesce(me.points, 0),
    'place', my_place);
END $$;

CREATE FUNCTION public.yolka_give() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE me public.yolka_players; n integer;
BEGIN
  PERFORM public.assert_game_access();
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
  IF now() >= public.yolka_ends_at() THEN RAISE EXCEPTION 'Yolka yarışı bitib'; END IF;
  SELECT * INTO me FROM public.yolka_players WHERE user_id = auth.uid() FOR UPDATE;
  n := coalesce(me.o1 + me.o2 + me.o3 + me.o4 + me.o5, 0);
  IF n <= 0 THEN RAISE EXCEPTION 'Təhvil veriləcək bəzək yoxdur'; END IF;
  UPDATE public.yolka_players SET points = points + n, o1 = 0, o2 = 0, o3 = 0, o4 = 0, o5 = 0, points_at = clock_timestamp() WHERE user_id = auth.uid();
  RETURN public.yolka_read();
END $$;

CREATE FUNCTION public.yolka_settle() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE w record; lvl integer; bonus integer; stone uuid; prize text;
BEGIN
  IF now() < public.yolka_ends_at() - interval '30 seconds' OR EXISTS(SELECT 1 FROM public.yolka_rewards) THEN RETURN; END IF;
  FOR w IN SELECT r.user_id, r.points, r.place::integer AS place FROM public.yolka_ranked() r WHERE r.place <= 10 ORDER BY r.place LOOP
    SELECT level INTO lvl FROM public.profiles WHERE id = w.user_id FOR UPDATE;
    IF NOT FOUND THEN CONTINUE; END IF;
    bonus := public.yolka_exp_bonus(lvl);
    INSERT INTO public.yolka_rewards(place, user_id, points, exp_bonus) VALUES (w.place, w.user_id, w.points, bonus);
    UPDATE public.profiles SET exp = exp + bonus,
      gold = gold + CASE WHEN w.place = 1 THEN 10000000 WHEN w.place <= 4 THEN 2000000 ELSE 0 END,
      vip_until = CASE WHEN w.place = 1 THEN greatest(coalesce(vip_until, now()), now()) + interval '7 days' ELSE vip_until END
    WHERE id = w.user_id;
    PERFORM public.apply_level_up(w.user_id);
    IF w.place IN (2, 3) THEN
      SELECT id INTO stone FROM public.game_consumables WHERE kind = 'stone' AND name = CASE WHEN w.place = 2 THEN 'Yaşıl Almaz' ELSE 'Qara Almaz' END ORDER BY created_at LIMIT 1;
      IF stone IS NOT NULL THEN
        PERFORM set_config('request.jwt.claim.sub', w.user_id::text, true);
        PERFORM set_config('request.jwt.claims', json_build_object('sub', w.user_id, 'role', 'authenticated')::text, true);
        PERFORM set_config('app.box_reward', w.user_id::text, true);
        INSERT INTO public.player_consumables(user_id, consumable_id, kind, price_paid) SELECT w.user_id, stone, 'stone', 0 FROM generate_series(1, 3);
        PERFORM set_config('app.box_reward', '', true);
        PERFORM set_config('request.jwt.claim.sub', '', true);
        PERFORM set_config('request.jwt.claims', '', true);
      END IF;
    END IF;
    prize := CASE w.place WHEN 1 THEN '7 günlük VIP, 10 000 000 Qızıl və ' WHEN 2 THEN '3 Yaşıl Almaz, 2 000 000 Qızıl və ' WHEN 3 THEN '3 Qara Almaz, 2 000 000 Qızıl və ' WHEN 4 THEN '2 000 000 Qızıl və ' ELSE '' END || bonus || ' Təcrübə';
    INSERT INTO public.system_messages(user_id, body) VALUES (w.user_id, 'Yeni İl Yolkası: siz ' || w.place || '-ci yeri tutdunuz! Mükafatınız: ' || prize || '. Yeni iliniz mübarək!');
  END LOOP;
END $$;

REVOKE ALL ON FUNCTION public.yolka_ranked() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.yolka_mob_drop() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.yolka_settle() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.yolka_read() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.yolka_give() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.yolka_read() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.yolka_give() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.yolka_settle() TO service_role;

SELECT cron.schedule('yolka-new-year-rewards', '59 19 31 12 *', $$SELECT public.yolka_settle()$$);