CREATE OR REPLACE FUNCTION public.arena_tour_pair(_t uuid, _round integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE ids uuid[]; n integer; i integer := 1; bye uuid;
BEGIN
  PERFORM 1 FROM public.arena_tournaments WHERE id = _t FOR UPDATE;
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
REVOKE EXECUTE ON FUNCTION public.arena_tour_pair(uuid,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arena_tour_pair(uuid,integer) TO service_role;