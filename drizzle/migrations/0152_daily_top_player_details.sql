CREATE OR REPLACE FUNCTION public.daily_top_compute(_day date) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH b AS (SELECT (_day::timestamp AT TIME ZONE 'Asia/Baku') s),
  m AS (SELECT mb.user_id, count(*)::int v FROM mob_battles mb, b WHERE mb.status='won' AND mb.completed_at >= b.s AND mb.completed_at < b.s + interval '1 day' GROUP BY mb.user_id ORDER BY v DESC, min(mb.completed_at) LIMIT 1),
  a AS (SELECT pp.user_id, pp.today_seconds v FROM player_presence pp WHERE pp.today_date=_day AND pp.today_seconds>0 ORDER BY pp.today_seconds DESC LIMIT 1)
  SELECT jsonb_build_object(
    'mobs', (SELECT jsonb_build_object('user_id', m.user_id, 'login', p.login, 'level', p.level, 'side', p.side, 'vip_until', p.vip_until, 'value', m.v) FROM m JOIN profiles p ON p.id=m.user_id),
    'active', (SELECT jsonb_build_object('user_id', a.user_id, 'login', p.login, 'level', p.level, 'side', p.side, 'vip_until', p.vip_until, 'value', a.v) FROM a JOIN profiles p ON p.id=a.user_id));
$$;
REVOKE ALL ON FUNCTION public.daily_top_compute(date) FROM PUBLIC, anon, authenticated;