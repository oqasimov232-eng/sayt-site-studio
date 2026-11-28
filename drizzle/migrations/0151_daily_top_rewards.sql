CREATE TABLE public.daily_top_rewards (day date NOT NULL, kind text NOT NULL, user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, value integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (day, kind));
GRANT SELECT ON public.daily_top_rewards TO authenticated;
GRANT ALL ON public.daily_top_rewards TO service_role;
ALTER TABLE public.daily_top_rewards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read top rewards" ON public.daily_top_rewards FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.daily_top_compute(_day date) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH b AS (SELECT (_day::timestamp AT TIME ZONE 'Asia/Baku') s),
  m AS (SELECT mb.user_id, count(*)::int v FROM mob_battles mb, b WHERE mb.status='won' AND mb.completed_at >= b.s AND mb.completed_at < b.s + interval '1 day' GROUP BY mb.user_id ORDER BY v DESC, min(mb.completed_at) LIMIT 1),
  a AS (SELECT pp.user_id, pp.today_seconds v FROM player_presence pp WHERE pp.today_date=_day AND pp.today_seconds>0 ORDER BY pp.today_seconds DESC LIMIT 1)
  SELECT jsonb_build_object(
    'mobs', (SELECT jsonb_build_object('user_id', m.user_id, 'login', p.login, 'value', m.v) FROM m JOIN profiles p ON p.id=m.user_id),
    'active', (SELECT jsonb_build_object('user_id', a.user_id, 'login', p.login, 'value', a.v) FROM a JOIN profiles p ON p.id=a.user_id));
$$;

CREATE OR REPLACE FUNCTION public.daily_top_read() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 RETURN public.daily_top_compute((now() AT TIME ZONE 'Asia/Baku')::date); END $$;
REVOKE ALL ON FUNCTION public.daily_top_compute(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.daily_top_read() TO authenticated;

CREATE OR REPLACE FUNCTION public.daily_top_settle() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d date := (now() AT TIME ZONE 'Asia/Baku')::date; r jsonb := public.daily_top_compute(d); u uuid;
BEGIN
 IF r->'active' IS NOT NULL AND r->>'active' <> 'null' THEN u := (r->'active'->>'user_id')::uuid;
  INSERT INTO daily_top_rewards(day,kind,user_id,value) VALUES (d,'active',u,(r->'active'->>'value')::int) ON CONFLICT DO NOTHING;
  IF FOUND THEN UPDATE profiles SET brilliant = brilliant + 25 WHERE id=u; END IF; END IF;
 IF r->'mobs' IS NOT NULL AND r->>'mobs' <> 'null' THEN u := (r->'mobs'->>'user_id')::uuid;
  INSERT INTO daily_top_rewards(day,kind,user_id,value) VALUES (d,'mobs',u,(r->'mobs'->>'value')::int) ON CONFLICT DO NOTHING;
  IF FOUND THEN UPDATE profiles SET exp = exp + 2000 WHERE id=u; PERFORM public.apply_level_up(u); END IF; END IF;
END $$;
REVOKE ALL ON FUNCTION public.daily_top_settle() FROM PUBLIC, anon, authenticated;
SELECT cron.schedule('daily-top-rewards', '59 19 * * *', $$SELECT public.daily_top_settle()$$);