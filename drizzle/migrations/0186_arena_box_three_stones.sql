-- Royal Castle champion box 5 holds only one of three stones; Dragon Castle keeps its own rule in dragon_action.
CREATE OR REPLACE FUNCTION public.arena_tour_box(_box integer) RETURNS jsonb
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
    UNION ALL SELECT id, kind FROM public.game_consumables WHERE _box = 5 AND kind = 'stone' AND (name ILIKE '%qara%' OR name ILIKE '%yaşıl%' OR name ILIKE '%göy%')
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
REVOKE EXECUTE ON FUNCTION public.arena_tour_box(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.arena_tour_box(integer) TO authenticated, service_role;