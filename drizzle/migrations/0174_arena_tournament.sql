CREATE TABLE public.arena_tournaments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day date NOT NULL UNIQUE,
  starts_at timestamptz NOT NULL,
  join_until timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'joining' CHECK (status IN ('joining','running','finished')),
  round integer NOT NULL DEFAULT 0,
  champion uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.arena_tournaments TO authenticated;
GRANT ALL ON public.arena_tournaments TO service_role;
ALTER TABLE public.arena_tournaments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read tournaments" ON public.arena_tournaments FOR SELECT TO authenticated USING (true);

CREATE TABLE public.arena_tournament_players (
  tournament_id uuid NOT NULL REFERENCES public.arena_tournaments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  alive boolean NOT NULL DEFAULT true,
  byes integer NOT NULL DEFAULT 0,
  out_round integer,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tournament_id, user_id)
);
GRANT SELECT ON public.arena_tournament_players TO authenticated;
GRANT ALL ON public.arena_tournament_players TO service_role;
ALTER TABLE public.arena_tournament_players ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read tournament players" ON public.arena_tournament_players FOR SELECT TO authenticated USING (true);

CREATE TABLE public.arena_tournament_rewards (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tournament_id uuid NOT NULL REFERENCES public.arena_tournaments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  box smallint NOT NULL CHECK (box BETWEEN 1 AND 5),
  reward_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tournament_id, user_id, box)
);
GRANT SELECT ON public.arena_tournament_rewards TO authenticated;
GRANT ALL ON public.arena_tournament_rewards TO service_role;
ALTER TABLE public.arena_tournament_rewards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read own arena rewards" ON public.arena_tournament_rewards FOR SELECT TO authenticated USING (auth.uid() = user_id);

ALTER TABLE public.arena_matches ADD COLUMN IF NOT EXISTS tournament_id uuid REFERENCES public.arena_tournaments(id) ON DELETE CASCADE, ADD COLUMN IF NOT EXISTS round integer;
CREATE INDEX arena_matches_tournament ON public.arena_matches (tournament_id, round) WHERE tournament_id IS NOT NULL;

CREATE FUNCTION public.arena_tour_start() RETURNS timestamptz LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT ((now() AT TIME ZONE 'Asia/Baku')::date + time '18:00') AT TIME ZONE 'Asia/Baku'
$$;

-- Random pairs among the players still in; with an odd count the player with the fewest free passes skips the round.
CREATE FUNCTION public.arena_tour_pair(_t uuid, _round integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE ids uuid[]; n integer; i integer := 1; bye uuid;
BEGIN
  SELECT array_agg(user_id ORDER BY random()) INTO ids FROM public.arena_tournament_players WHERE tournament_id = _t AND alive;
  n := COALESCE(array_length(ids, 1), 0);
  IF n % 2 = 1 THEN
    SELECT user_id INTO bye FROM public.arena_tournament_players WHERE tournament_id = _t AND alive ORDER BY byes, random() LIMIT 1;
    UPDATE public.arena_tournament_players SET byes = byes + 1 WHERE tournament_id = _t AND user_id = bye;
    ids := array_remove(ids, bye); n := n - 1;
  END IF;
  WHILE i < n LOOP
    INSERT INTO public.arena_matches (p1, p2, status, started_at, tournament_id, round)
    VALUES (ids[i], ids[i + 1], 'active', now() + interval '15 seconds', _t, _round);
    i := i + 2;
  END LOOP;
  UPDATE public.arena_tournaments SET status = 'running', round = _round WHERE id = _t;
END $$;

-- Moves the tournament on when its time has come; never waits for another caller doing the same.
CREATE FUNCTION public.arena_tour_advance(_t uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.arena_tournaments; n integer;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtextextended('arena_tour' || _t::text, 0)) THEN RETURN; END IF;
  SELECT * INTO t FROM public.arena_tournaments WHERE id = _t;
  IF NOT FOUND THEN RETURN; END IF;
  IF t.status = 'joining' AND now() >= t.join_until THEN
    SELECT count(*) INTO n FROM public.arena_tournament_players WHERE tournament_id = _t;
    IF n < 2 THEN UPDATE public.arena_tournaments SET status = 'finished' WHERE id = _t;
    ELSE PERFORM public.arena_tour_pair(_t, 1); END IF;
  ELSIF t.status = 'running' AND NOT EXISTS (SELECT 1 FROM public.arena_matches WHERE tournament_id = _t AND round = t.round AND status <> 'finished') THEN
    SELECT count(*) INTO n FROM public.arena_tournament_players WHERE tournament_id = _t AND alive;
    IF n <= 1 THEN
      UPDATE public.arena_tournaments SET status = 'finished',
        champion = (SELECT user_id FROM public.arena_tournament_players WHERE tournament_id = _t AND alive LIMIT 1) WHERE id = _t;
    ELSE PERFORM public.arena_tour_pair(_t, t.round + 1); END IF;
  END IF;
END $$;

-- The result is written only by the server after it replays the battle; players cannot call this.
CREATE FUNCTION public.arena_settle(_match uuid, _winner smallint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m public.arena_matches;
BEGIN
  UPDATE public.arena_matches
     SET status = 'finished', finished_at = now(), winner = CASE _winner WHEN 0 THEN p1 WHEN 1 THEN p2 ELSE NULL END
   WHERE id = _match AND status = 'active' RETURNING * INTO m;
  IF FOUND AND m.tournament_id IS NOT NULL THEN
    UPDATE public.arena_tournament_players SET alive = false, out_round = m.round
     WHERE tournament_id = m.tournament_id AND user_id = CASE WHEN m.winner = m.p1 THEN m.p2 ELSE m.p1 END;
    PERFORM public.arena_tour_advance(m.tournament_id);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.arena_leave(_match uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); m public.arena_matches;
BEGIN
  DELETE FROM public.arena_matches WHERE id = _match AND status = 'waiting' AND p1 = u;
  UPDATE public.arena_matches
     SET status = 'finished', finished_at = now(), winner = CASE WHEN p1 = u THEN p2 ELSE p1 END
   WHERE id = _match AND status = 'active' AND (p1 = u OR p2 = u) RETURNING * INTO m;
  IF FOUND AND m.tournament_id IS NOT NULL THEN
    UPDATE public.arena_tournament_players SET alive = false, out_round = m.round WHERE tournament_id = m.tournament_id AND user_id = u;
    PERFORM public.arena_tour_advance(m.tournament_id);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.arena_state(_match uuid, _after bigint DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); m public.arena_matches;
BEGIN
  IF u IS NULL THEN RETURN jsonb_build_object('status', 'gone'); END IF;
  -- Tournament battles can be watched by any signed-in player; other battles only by their two players.
  SELECT * INTO m FROM public.arena_matches WHERE id = _match AND (p1 = u OR p2 = u OR tournament_id IS NOT NULL);
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'gone'); END IF;
  IF m.status = 'waiting' AND m.p1 = u THEN UPDATE public.arena_matches SET seen_at = now() WHERE id = m.id; END IF;
  RETURN jsonb_build_object(
    'status', m.status,
    'side', CASE WHEN m.p2 = u THEN 1 ELSE 0 END,
    'watch', (m.p1 <> u AND m.p2 IS DISTINCT FROM u),
    'tour', m.tournament_id IS NOT NULL,
    'elapsed', CASE WHEN m.started_at IS NULL THEN NULL ELSE floor(extract(epoch FROM (clock_timestamp() - m.started_at)) * 1000)::integer END,
    'names', jsonb_build_array((SELECT login FROM public.profiles WHERE id = m.p1), (SELECT login FROM public.profiles WHERE id = m.p2)),
    'winner', CASE WHEN m.status <> 'finished' THEN NULL WHEN m.winner = m.p1 THEN 0 WHEN m.winner = m.p2 THEN 1 ELSE 2 END,
    'deploys', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', d.id, 'side', CASE WHEN d.user_id = m.p1 THEN 0 ELSE 1 END, 'card', d.card, 'lane', d.lane, 'at', d.at_ms, 'x', d.x, 'y', d.y, 'spent', CASE WHEN d.user_id = u THEN d.spent_ms ELSE NULL END) ORDER BY d.id)
                          FROM public.arena_deploys d WHERE d.match_id = m.id AND d.id > _after), '[]'::jsonb));
END $$;

CREATE FUNCTION public.arena_tour_join() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); s timestamptz := public.arena_tour_start(); t public.arena_tournaments;
BEGIN
  PERFORM public.assert_game_access();
  IF u IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur.'; END IF;
  IF now() < s OR now() >= s + interval '15 minutes' THEN RAISE EXCEPTION 'Turnirə qoşulma yalnız 18:00–18:15 arasında mümkündür.'; END IF;
  INSERT INTO public.arena_tournaments (day, starts_at, join_until)
  VALUES ((now() AT TIME ZONE 'Asia/Baku')::date, s, s + interval '15 minutes') ON CONFLICT (day) DO NOTHING;
  SELECT * INTO t FROM public.arena_tournaments WHERE day = (now() AT TIME ZONE 'Asia/Baku')::date;
  IF t.status <> 'joining' THEN RAISE EXCEPTION 'Turnir artıq başlayıb.'; END IF;
  INSERT INTO public.arena_tournament_players (tournament_id, user_id) VALUES (t.id, u) ON CONFLICT DO NOTHING;
END $$;

CREATE FUNCTION public.arena_tour_read() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); s timestamptz := public.arena_tour_start(); t public.arena_tournaments; prize uuid;
BEGIN
  IF u IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur.'; END IF;
  SELECT * INTO t FROM public.arena_tournaments WHERE day = (now() AT TIME ZONE 'Asia/Baku')::date;
  IF FOUND THEN
    PERFORM public.arena_tour_advance(t.id);
    SELECT * INTO t FROM public.arena_tournaments WHERE id = t.id;
  END IF;
  SELECT id INTO prize FROM public.arena_tournaments WHERE champion = u AND day > (now() AT TIME ZONE 'Asia/Baku')::date - 7 ORDER BY day DESC LIMIT 1;
  RETURN jsonb_build_object(
    'now', floor(extract(epoch FROM now()) * 1000),
    'starts', floor(extract(epoch FROM s) * 1000),
    'join_until', floor(extract(epoch FROM s + interval '15 minutes') * 1000),
    'status', COALESCE(t.status, 'none'),
    'round', COALESCE(t.round, 0),
    'count', (SELECT count(*) FROM public.arena_tournament_players WHERE tournament_id = t.id),
    'alive', (SELECT count(*) FROM public.arena_tournament_players WHERE tournament_id = t.id AND alive),
    'joined', EXISTS (SELECT 1 FROM public.arena_tournament_players WHERE tournament_id = t.id AND user_id = u),
    'me_alive', COALESCE((SELECT alive FROM public.arena_tournament_players WHERE tournament_id = t.id AND user_id = u), false),
    'players', COALESCE((SELECT jsonb_agg(x.login) FROM (SELECT p.login FROM public.arena_tournament_players tp JOIN public.profiles p ON p.id = tp.user_id WHERE tp.tournament_id = t.id ORDER BY tp.joined_at LIMIT 100) x), '[]'::jsonb),
    'champion', (SELECT login FROM public.profiles WHERE id = t.champion),
    'my_match', (SELECT id FROM public.arena_matches WHERE tournament_id = t.id AND round = t.round AND status = 'active' AND (p1 = u OR p2 = u) LIMIT 1),
    'matches', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', m.id, 'a', (SELECT login FROM public.profiles WHERE id = m.p1), 'b', (SELECT login FROM public.profiles WHERE id = m.p2),
        'done', m.status = 'finished', 'winner', CASE WHEN m.status <> 'finished' THEN NULL WHEN m.winner = m.p1 THEN 0 ELSE 1 END,
        'stale', m.status = 'active' AND m.started_at < now() - interval '183 seconds') ORDER BY m.created_at, m.id)
      FROM public.arena_matches m WHERE m.tournament_id = t.id AND m.round = t.round), '[]'::jsonb),
    'prize', prize,
    'boxes', COALESCE((SELECT jsonb_agg(jsonb_build_object('box', r.box, 'reward_name', r.reward_name) ORDER BY r.box) FROM public.arena_tournament_rewards r WHERE r.tournament_id = prize AND r.user_id = u), '[]'::jsonb));
END $$;

-- The champion opens each of the five boxes once; contents follow the Dragon Castle boxes.
CREATE FUNCTION public.arena_tour_box(_box integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); prize uuid; lvl integer; choice record; it public.game_items; c public.game_consumables; reward text; stats jsonb;
BEGIN
  PERFORM public.assert_game_access();
  IF u IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur.'; END IF;
  IF _box IS NULL OR _box NOT BETWEEN 1 AND 5 THEN RAISE EXCEPTION 'Qutunu seçin'; END IF;
  SELECT id INTO prize FROM public.arena_tournaments WHERE champion = u AND day > (now() AT TIME ZONE 'Asia/Baku')::date - 7 ORDER BY day DESC LIMIT 1;
  IF prize IS NULL THEN RAISE EXCEPTION 'Qutuları yalnız turnirin çempionu aça bilər.'; END IF;
  SELECT level INTO lvl FROM public.profiles WHERE id = u FOR UPDATE;
  IF EXISTS (SELECT 1 FROM public.arena_tournament_rewards WHERE tournament_id = prize AND user_id = u AND box = _box) THEN RAISE EXCEPTION 'Bu qutunu artıq açmısınız'; END IF;
  SELECT * INTO choice FROM (
    SELECT id, 'item'::text AS kind FROM public.game_items WHERE level = lvl AND _box <> 5
    UNION ALL SELECT id, kind FROM public.game_consumables WHERE _box = 5 AND ((kind = 'potion' AND boost_pct = 40 AND potion_stat <> 'heal') OR (kind = 'stone' AND boost_pct = 10 AND (name ILIKE '%qara%' OR name ILIKE '%yaşıl%')))
  ) s ORDER BY random() LIMIT 1;
  IF choice.id IS NULL THEN RAISE EXCEPTION 'Qutu mükafatları kataloqda yoxdur'; END IF;
  INSERT INTO public.arena_tournament_rewards (tournament_id, user_id, box, reward_name) VALUES (prize, u, _box, '');
  PERFORM set_config('app.box_reward', u::text, true);
  IF choice.kind = 'item' THEN
    SELECT * INTO it FROM public.game_items WHERE id = choice.id;
    stats := public.roll_item_stats(it, 'green');
    INSERT INTO public.player_items (user_id, item_id, rarity, stats, finder_id, price_paid) VALUES (u, it.id, 'green', stats, u, it.price_gold);
    reward := it.name;
  ELSE
    SELECT * INTO c FROM public.game_consumables WHERE id = choice.id;
    INSERT INTO public.player_consumables (user_id, consumable_id, kind) VALUES (u, c.id, c.kind);
    reward := c.name;
  END IF;
  PERFORM set_config('app.box_reward', '0', true);
  UPDATE public.arena_tournament_rewards SET reward_name = reward WHERE tournament_id = prize AND user_id = u AND box = _box;
  RETURN jsonb_build_object('message', reward || ' çantanıza göndərildi.');
END $$;

REVOKE EXECUTE ON FUNCTION public.arena_tour_start(), public.arena_tour_pair(uuid, integer), public.arena_tour_advance(uuid), public.arena_settle(uuid, smallint), public.arena_tour_join(), public.arena_tour_read(), public.arena_tour_box(integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.arena_finish(uuid, smallint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arena_settle(uuid, smallint) TO service_role;
GRANT EXECUTE ON FUNCTION public.arena_tour_join(), public.arena_tour_read(), public.arena_tour_box(integer) TO authenticated, service_role;