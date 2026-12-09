CREATE FUNCTION public.daily_quest_coord_award(_uid uuid, _cur integer, _from integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE d date := (now() AT TIME ZONE 'Asia/Baku')::date; st integer; dist integer; q record; won jsonb := '[]'::jsonb;
BEGIN
 INSERT INTO public.daily_quest_starts(user_id, day, start_coordinate) VALUES (_uid, d, COALESCE(_from, _cur)) ON CONFLICT DO NOTHING;
 SELECT start_coordinate INTO st FROM public.daily_quest_starts WHERE user_id = _uid AND day = d;
 dist := abs(_cur - st);
 IF dist < 100 THEN RETURN NULL; END IF;
 FOR q IN SELECT * FROM (VALUES ('coord100', 100, 800, 0), ('coord250', 250, 0, 150), ('coord550', 550, 0, 400)) v(k, n, g, e) WHERE dist >= v.n LOOP
  INSERT INTO public.daily_quest_completions(user_id, day, quest, reward_gold, reward_exp) VALUES (_uid, d, q.k, q.g, q.e) ON CONFLICT DO NOTHING;
  IF FOUND THEN
   UPDATE public.profiles SET gold = gold + q.g, exp = exp + q.e WHERE id = _uid;
   PERFORM public.apply_level_up(_uid);
   won := won || jsonb_build_object('quest', q.k, 'gold', q.g, 'exp', q.e);
  END IF;
 END LOOP;
 RETURN NULLIF(won, '[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.daily_quest_coord_award(uuid, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.daily_quest_coord_award(uuid, integer, integer) TO service_role;
DO $migration$
DECLARE definition text;
 a text := 'next_mob uuid; b uuid; active_b uuid;';
 r text := ' RETURN jsonb_build_object(''coordinate'',c.coordinate,''previous'',c.previous_coordinate,''mob'',c.encounter_mob,''battle'',b);';
BEGIN
 SELECT pg_get_functiondef('public.castle_light_action(text)'::regprocedure) INTO definition;
 IF position(a IN definition) = 0 OR position(r IN definition) = 0 THEN RAISE EXCEPTION 'Qala hərəkət qaydası tapılmadı'; END IF;
 definition := replace(definition, a, a || ' quest jsonb;');
 definition := replace(definition, r, ' IF _action IN (''forward'',''back'') THEN quest:=public.daily_quest_coord_award(auth.uid(),c.coordinate,c.previous_coordinate); END IF;' || chr(10) || ' RETURN jsonb_build_object(''coordinate'',c.coordinate,''previous'',c.previous_coordinate,''mob'',c.encounter_mob,''battle'',b)||CASE WHEN quest IS NULL THEN ''{}''::jsonb ELSE jsonb_build_object(''quest'',quest) END;');
 EXECUTE definition;
END $migration$;