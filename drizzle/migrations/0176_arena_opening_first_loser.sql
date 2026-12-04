ALTER TABLE public.arena_tournaments ADD COLUMN opening_waiter uuid, ADD COLUMN opening_retry_match uuid REFERENCES public.arena_matches(id);

CREATE OR REPLACE FUNCTION public.arena_tour_pair(_t uuid, _round integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE ids uuid[]; n integer; i integer := 1; bye uuid;
BEGIN
  SELECT * FROM public.arena_tournaments WHERE id = _t FOR UPDATE;
  SELECT array_agg(user_id ORDER BY random()) INTO ids FROM public.arena_tournament_players WHERE tournament_id = _t AND alive;
  n := COALESCE(array_length(ids, 1), 0);
  IF n % 2 = 1 THEN
    SELECT user_id INTO bye FROM public.arena_tournament_players WHERE tournament_id = _t AND alive ORDER BY byes, random() LIMIT 1;
    IF _round = 1 THEN
      UPDATE public.arena_tournaments SET opening_waiter = bye WHERE id = _t;
    ELSE
      UPDATE public.arena_tournament_players SET byes = byes + 1 WHERE tournament_id = _t AND user_id = bye;
    END IF;
    ids := array_remove(ids, bye); n := n - 1;
  END IF;
  WHILE i < n LOOP
    INSERT INTO public.arena_matches (p1, p2, status, started_at, tournament_id, round)
    VALUES (ids[i], ids[i + 1], 'active', now() + interval '15 seconds', _t, _round);
    i := i + 2;
  END LOOP;
  UPDATE public.arena_tournaments SET status = 'running', round = _round WHERE id = _t;
END $$;

CREATE FUNCTION public.arena_tour_result() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.arena_tournaments; loser uuid; retry uuid;
BEGIN
  IF NEW.tournament_id IS NULL OR NEW.status <> 'finished' OR OLD.status <> 'active' THEN RETURN NEW; END IF;
  SELECT * INTO t FROM public.arena_tournaments WHERE id = NEW.tournament_id FOR UPDATE;
  IF NOT FOUND OR t.status <> 'running' OR NEW.round <> t.round THEN RETURN NEW; END IF;
  IF NEW.winner IS NULL OR NEW.winner NOT IN (NEW.p1, NEW.p2) THEN
    RAISE EXCEPTION 'Turnir nəticəsi server tərəfindən təsdiqlənməlidir.';
  END IF;
  loser := CASE WHEN NEW.winner = NEW.p1 THEN NEW.p2 ELSE NEW.p1 END;
  UPDATE public.arena_tournament_players SET alive = false, out_round = NEW.round
    WHERE tournament_id = t.id AND user_id = loser;
  -- The tournament row lock makes the first committed loss the only retry candidate.
  -- Clearing the waiter and recording the match in this same transaction prevents replay or selection.
  IF NEW.round = 1 AND t.opening_waiter IS NOT NULL AND t.opening_retry_match IS NULL THEN
    INSERT INTO public.arena_matches (p1, p2, status, started_at, tournament_id, round)
      VALUES (t.opening_waiter, loser, 'active', clock_timestamp() + interval '15 seconds', t.id, 1)
      RETURNING id INTO retry;
    UPDATE public.arena_tournament_players SET alive = true, out_round = NULL
      WHERE tournament_id = t.id AND user_id = loser;
    UPDATE public.arena_tournaments SET opening_waiter = NULL, opening_retry_match = retry WHERE id = t.id;
  END IF;
  PERFORM public.arena_tour_advance(t.id);
  RETURN NEW;
END $$;
CREATE TRIGGER arena_tour_confirmed_result AFTER UPDATE OF status ON public.arena_matches
FOR EACH ROW WHEN (OLD.status = 'active' AND NEW.status = 'finished') EXECUTE FUNCTION public.arena_tour_result();

CREATE OR REPLACE FUNCTION public.arena_settle(_match uuid, _winner smallint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _winner IS NULL OR _winner NOT IN (0,1) THEN
    IF EXISTS (SELECT 1 FROM public.arena_matches WHERE id = _match AND tournament_id IS NOT NULL) THEN
      RAISE EXCEPTION 'Turnirdə qalib təsdiqlənməlidir.';
    END IF;
  END IF;
  UPDATE public.arena_matches
    SET status = 'finished', finished_at = clock_timestamp(), winner = CASE _winner WHEN 0 THEN p1 WHEN 1 THEN p2 ELSE NULL END
    WHERE id = _match AND status = 'active';
END $$;

CREATE OR REPLACE FUNCTION public.arena_leave(_match uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid();
BEGIN
  DELETE FROM public.arena_matches WHERE id = _match AND status = 'waiting' AND p1 = u;
  UPDATE public.arena_matches
    SET status = 'finished', finished_at = clock_timestamp(), winner = CASE WHEN p1 = u THEN p2 ELSE p1 END
    WHERE id = _match AND status = 'active' AND (p1 = u OR p2 = u);
END $$;

REVOKE EXECUTE ON FUNCTION public.arena_tour_pair(uuid,integer), public.arena_tour_result(), public.arena_settle(uuid,smallint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arena_tour_pair(uuid,integer), public.arena_tour_result(), public.arena_settle(uuid,smallint) TO service_role;
REVOKE EXECUTE ON FUNCTION public.arena_leave(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.arena_leave(uuid) TO authenticated, service_role;