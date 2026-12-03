ALTER TABLE public.arena_deploys ADD COLUMN IF NOT EXISTS x smallint, ADD COLUMN IF NOT EXISTS y smallint;

DROP FUNCTION IF EXISTS public.arena_deploy(uuid, text, smallint);

CREATE FUNCTION public.arena_deploy(_match uuid, _card text, _lane smallint, _x smallint DEFAULT NULL, _y smallint DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE u uuid := auth.uid(); m public.arena_matches; elapsed integer; cost integer; mana numeric := 5000; t integer := 0; r record; new_id bigint; side integer; ln smallint := _lane;
BEGIN
  cost := CASE _card WHEN 'skeleton' THEN 2 WHEN 'archer' THEN 3 WHEN 'knight' THEN 3 WHEN 'vampire' THEN 4 WHEN 'golem' THEN 5 WHEN 'fireball' THEN 4 ELSE NULL END;
  IF cost IS NULL THEN RAISE EXCEPTION 'Kart tapılmadı.'; END IF;
  SELECT * INTO m FROM public.arena_matches WHERE id = _match AND (p1 = u OR p2 = u);
  IF NOT FOUND OR m.status <> 'active' THEN RAISE EXCEPTION 'Döyüş aktiv deyil.'; END IF;
  side := CASE WHEN m.p1 = u THEN 0 ELSE 1 END;
  IF (_x IS NULL) <> (_y IS NULL) THEN RAISE EXCEPTION 'Yer yanlışdır.'; END IF;
  IF _x IS NOT NULL THEN
    IF _x < 50 OR _x > 950 OR _y < 40 OR _y > 960 THEN RAISE EXCEPTION 'Yer yanlışdır.'; END IF;
    -- Fighters may only be dropped on the caller's own half; the fireball can land anywhere.
    IF _card <> 'fireball' AND ((side = 0 AND _y < 540) OR (side = 1 AND _y > 460)) THEN
      RAISE EXCEPTION 'Döyüşçünü yalnız öz ərazinizə buraxa bilərsiniz.';
    END IF;
    ln := CASE WHEN _x < 500 THEN 0 ELSE 1 END;
  END IF;
  IF ln IS NULL OR ln NOT IN (0,1) THEN RAISE EXCEPTION 'Cığır yanlışdır.'; END IF;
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
  INSERT INTO public.arena_deploys (match_id, user_id, card, lane, spent_ms, at_ms, x, y)
  VALUES (_match, u, _card, ln, elapsed, elapsed + 1000, _x, _y) RETURNING id INTO new_id;
  RETURN jsonb_build_object('id', new_id, 'side', side, 'card', _card, 'lane', ln, 'at', elapsed + 1000, 'spent', elapsed, 'x', _x, 'y', _y);
END $function$;

REVOKE EXECUTE ON FUNCTION public.arena_deploy(uuid, text, smallint, smallint, smallint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.arena_deploy(uuid, text, smallint, smallint, smallint) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.arena_state(_match uuid, _after bigint DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    'deploys', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', d.id, 'side', CASE WHEN d.user_id = m.p1 THEN 0 ELSE 1 END, 'card', d.card, 'lane', d.lane, 'at', d.at_ms, 'x', d.x, 'y', d.y, 'spent', CASE WHEN d.user_id = u THEN d.spent_ms ELSE NULL END) ORDER BY d.id)
                          FROM public.arena_deploys d WHERE d.match_id = m.id AND d.id > _after), '[]'::jsonb));
END $function$;