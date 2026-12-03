CREATE TABLE public.arena_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  p1 uuid NOT NULL,
  p2 uuid,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','active','finished')),
  started_at timestamptz,
  seen_at timestamptz NOT NULL DEFAULT now(),
  winner uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
GRANT SELECT ON public.arena_matches TO authenticated;
GRANT ALL ON public.arena_matches TO service_role;
ALTER TABLE public.arena_matches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read own arena matches" ON public.arena_matches FOR SELECT TO authenticated USING (auth.uid() = p1 OR auth.uid() = p2);
CREATE UNIQUE INDEX arena_matches_one_waiting ON public.arena_matches (p1) WHERE status = 'waiting';
CREATE INDEX arena_matches_open ON public.arena_matches (status, seen_at) WHERE status <> 'finished';
CREATE INDEX arena_matches_p1_open ON public.arena_matches (p1) WHERE status <> 'finished';
CREATE INDEX arena_matches_p2_open ON public.arena_matches (p2) WHERE status <> 'finished';

CREATE TABLE public.arena_deploys (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  match_id uuid NOT NULL REFERENCES public.arena_matches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  card text NOT NULL CHECK (card IN ('skeleton','archer','knight','vampire','golem','fireball')),
  lane smallint NOT NULL CHECK (lane IN (0,1)),
  spent_ms integer NOT NULL,
  at_ms integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.arena_deploys TO authenticated;
GRANT ALL ON public.arena_deploys TO service_role;
ALTER TABLE public.arena_deploys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read own arena deploys" ON public.arena_deploys FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.arena_matches m WHERE m.id = match_id AND (auth.uid() = m.p1 OR auth.uid() = m.p2)));
CREATE INDEX arena_deploys_match ON public.arena_deploys (match_id, id);

-- Energy gained between two moments of a match (thousandths): 1 per 2.8s, doubled in the last 60s.
CREATE OR REPLACE FUNCTION public.arena_mana_gain(_a integer, _b integer) RETURNS numeric
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT (GREATEST(LEAST(_b, 120000) - LEAST(_a, 120000), 0) * 5.0 / 14.0)
       + (GREATEST(GREATEST(_b, 120000) - GREATEST(_a, 120000), 0) * 5.0 / 7.0)
$$;

CREATE OR REPLACE FUNCTION public.arena_join() RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); m public.arena_matches;
BEGIN
  IF u IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur.'; END IF;
  UPDATE public.arena_matches SET status = 'finished', finished_at = now()
   WHERE status = 'active' AND (p1 = u OR p2 = u) AND started_at < now() - interval '190 seconds';
  SELECT * INTO m FROM public.arena_matches WHERE status <> 'finished' AND (p1 = u OR p2 = u) ORDER BY created_at DESC LIMIT 1;
  IF FOUND THEN
    IF m.status = 'waiting' THEN UPDATE public.arena_matches SET seen_at = now() WHERE id = m.id; END IF;
    RETURN m.id;
  END IF;
  SELECT * INTO m FROM public.arena_matches
   WHERE status = 'waiting' AND p1 <> u AND seen_at > now() - interval '8 seconds'
   ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF FOUND THEN
    UPDATE public.arena_matches SET p2 = u, status = 'active', started_at = now() + interval '4 seconds' WHERE id = m.id;
    RETURN m.id;
  END IF;
  BEGIN
    INSERT INTO public.arena_matches (p1) VALUES (u) RETURNING * INTO m;
  EXCEPTION WHEN unique_violation THEN
    SELECT * INTO m FROM public.arena_matches WHERE status = 'waiting' AND p1 = u;
  END;
  RETURN m.id;
END $$;

CREATE OR REPLACE FUNCTION public.arena_state(_match uuid, _after bigint DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); m public.arena_matches;
BEGIN
  SELECT * INTO m FROM public.arena_matches WHERE id = _match AND (p1 = u OR p2 = u);
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'gone'); END IF;
  IF m.status = 'waiting' THEN UPDATE public.arena_matches SET seen_at = now() WHERE id = m.id; END IF;
  RETURN jsonb_build_object(
    'status', m.status,
    'side', CASE WHEN m.p1 = u THEN 0 ELSE 1 END,
    'elapsed', CASE WHEN m.started_at IS NULL THEN NULL ELSE floor(extract(epoch FROM (clock_timestamp() - m.started_at)) * 1000)::integer END,
    'names', jsonb_build_array((SELECT login FROM public.profiles WHERE id = m.p1), (SELECT login FROM public.profiles WHERE id = m.p2)),
    'winner', CASE WHEN m.status <> 'finished' THEN NULL WHEN m.winner = m.p1 THEN 0 WHEN m.winner = m.p2 THEN 1 ELSE 2 END,
    'deploys', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', d.id, 'side', CASE WHEN d.user_id = m.p1 THEN 0 ELSE 1 END, 'card', d.card, 'lane', d.lane, 'at', d.at_ms, 'spent', CASE WHEN d.user_id = u THEN d.spent_ms ELSE NULL END) ORDER BY d.id)
                          FROM public.arena_deploys d WHERE d.match_id = m.id AND d.id > _after), '[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.arena_deploy(_match uuid, _card text, _lane smallint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); m public.arena_matches; elapsed integer; cost integer; mana numeric := 5000; t integer := 0; r record; new_id bigint;
BEGIN
  IF _lane NOT IN (0,1) THEN RAISE EXCEPTION 'Cığır yanlışdır.'; END IF;
  cost := CASE _card WHEN 'skeleton' THEN 2 WHEN 'archer' THEN 3 WHEN 'knight' THEN 3 WHEN 'vampire' THEN 4 WHEN 'golem' THEN 5 WHEN 'fireball' THEN 4 ELSE NULL END;
  IF cost IS NULL THEN RAISE EXCEPTION 'Kart tapılmadı.'; END IF;
  SELECT * INTO m FROM public.arena_matches WHERE id = _match AND (p1 = u OR p2 = u);
  IF NOT FOUND OR m.status <> 'active' THEN RAISE EXCEPTION 'Döyüş aktiv deyil.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_match::text || u::text, 0));
  elapsed := floor(extract(epoch FROM (clock_timestamp() - m.started_at)) * 1000)::integer;
  IF elapsed < 0 OR elapsed >= 180000 THEN RAISE EXCEPTION 'Döyüş aktiv deyil.'; END IF;
  FOR r IN SELECT spent_ms, card FROM public.arena_deploys WHERE match_id = _match AND user_id = u ORDER BY id LOOP
    mana := LEAST(10000, mana + public.arena_mana_gain(t, r.spent_ms))
          - 1000 * CASE r.card WHEN 'skeleton' THEN 2 WHEN 'archer' THEN 3 WHEN 'knight' THEN 3 WHEN 'vampire' THEN 4 WHEN 'golem' THEN 5 ELSE 4 END;
    t := r.spent_ms;
  END LOOP;
  mana := LEAST(10000, mana + public.arena_mana_gain(t, elapsed));
  IF mana < cost * 1000 - 150 THEN RAISE EXCEPTION 'Enerji çatmır.'; END IF;
  INSERT INTO public.arena_deploys (match_id, user_id, card, lane, spent_ms, at_ms)
  VALUES (_match, u, _card, _lane, elapsed, elapsed + 1000) RETURNING id INTO new_id;
  RETURN jsonb_build_object('id', new_id, 'side', CASE WHEN m.p1 = u THEN 0 ELSE 1 END, 'card', _card, 'lane', _lane, 'at', elapsed + 1000, 'spent', elapsed);
END $$;

-- No reward depends on the result yet; before rewards are added the outcome must be recomputed on the server.
CREATE OR REPLACE FUNCTION public.arena_finish(_match uuid, _winner smallint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid();
BEGIN
  UPDATE public.arena_matches
     SET status = 'finished', finished_at = now(), winner = CASE _winner WHEN 0 THEN p1 WHEN 1 THEN p2 ELSE NULL END
   WHERE id = _match AND status = 'active' AND (p1 = u OR p2 = u) AND started_at <= now();
END $$;

CREATE OR REPLACE FUNCTION public.arena_leave(_match uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid();
BEGIN
  DELETE FROM public.arena_matches WHERE id = _match AND status = 'waiting' AND p1 = u;
  UPDATE public.arena_matches
     SET status = 'finished', finished_at = now(), winner = CASE WHEN p1 = u THEN p2 ELSE p1 END
   WHERE id = _match AND status = 'active' AND (p1 = u OR p2 = u);
END $$;

REVOKE EXECUTE ON FUNCTION public.arena_join(), public.arena_state(uuid, bigint), public.arena_deploy(uuid, text, smallint), public.arena_finish(uuid, smallint), public.arena_leave(uuid), public.arena_mana_gain(integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.arena_join(), public.arena_state(uuid, bigint), public.arena_deploy(uuid, text, smallint), public.arena_finish(uuid, smallint), public.arena_leave(uuid) TO authenticated, service_role;