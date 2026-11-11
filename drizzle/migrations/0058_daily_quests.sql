CREATE TABLE public.daily_quest_starts (user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, day date NOT NULL, start_coordinate integer NOT NULL, PRIMARY KEY (user_id, day));
GRANT SELECT ON public.daily_quest_starts TO authenticated;
GRANT ALL ON public.daily_quest_starts TO service_role;
ALTER TABLE public.daily_quest_starts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own starts" ON public.daily_quest_starts FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.daily_quest_completions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, day date NOT NULL, quest text NOT NULL, reward_gold integer NOT NULL DEFAULT 0, reward_exp integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (user_id, day, quest));
GRANT SELECT ON public.daily_quest_completions TO authenticated;
GRANT ALL ON public.daily_quest_completions TO service_role;
ALTER TABLE public.daily_quest_completions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read completions" ON public.daily_quest_completions FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.daily_quests_read() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); d date := (now() AT TIME ZONE 'Asia/Baku')::date;
 day_start timestamptz := date_trunc('day', now() AT TIME ZONE 'Asia/Baku') AT TIME ZONE 'Asia/Baku';
 cur int; st int; kills int; dist int; q record;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 PERFORM 1 FROM profiles WHERE id = uid FOR UPDATE;
 SELECT coordinate INTO cur FROM player_castles WHERE user_id = uid; cur := COALESCE(cur, 1);
 INSERT INTO daily_quest_starts(user_id, day, start_coordinate) VALUES (uid, d, cur) ON CONFLICT DO NOTHING;
 SELECT start_coordinate INTO st FROM daily_quest_starts WHERE user_id = uid AND day = d;
 SELECT count(*) INTO kills FROM mob_battles WHERE user_id = uid AND status = 'won' AND completed_at >= day_start AND completed_at < day_start + interval '1 day';
 dist := abs(cur - st);
 FOR q IN SELECT * FROM (VALUES ('mobs300', kills >= 300, 1500, 0), ('coord100', dist >= 100, 800, 0), ('coord250', dist >= 250, 0, 150), ('coord550', dist >= 550, 0, 400)) v(k, ok, g, e) LOOP
  IF q.ok AND NOT EXISTS (SELECT 1 FROM daily_quest_completions WHERE user_id = uid AND day = d AND quest = q.k) THEN
   INSERT INTO daily_quest_completions(user_id, day, quest, reward_gold, reward_exp) VALUES (uid, d, q.k, q.g, q.e);
   UPDATE profiles SET gold = gold + q.g, exp = exp + q.e WHERE id = uid;
   PERFORM apply_level_up(uid);
  END IF;
 END LOOP;
 RETURN jsonb_build_object('kills', kills, 'distance', dist, 'start', st, 'coordinate', cur, 'completers', COALESCE((SELECT jsonb_agg(jsonb_build_object('user_id', c.user_id, 'login', p.login, 'quest', c.quest, 'gold', c.reward_gold, 'exp', c.reward_exp) ORDER BY c.created_at) FROM daily_quest_completions c JOIN profiles p ON p.id = c.user_id WHERE c.day = d), '[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.daily_quests_read() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.daily_quests_read() TO authenticated;