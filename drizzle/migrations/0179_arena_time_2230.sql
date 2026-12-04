CREATE OR REPLACE FUNCTION public.arena_tour_start() RETURNS timestamptz LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT ((now() AT TIME ZONE 'Asia/Baku')::date + time '22:30') AT TIME ZONE 'Asia/Baku'
$$;

DO $do$
DECLARE def text; fixed text;
BEGIN
  def := pg_get_functiondef('public.arena_tour_join()'::regprocedure);
  fixed := replace(def, '18:00–18:15', '22:30–22:45');
  IF fixed = def THEN RAISE EXCEPTION 'arena_tour_join text not found'; END IF;
  EXECUTE fixed;

  def := pg_get_functiondef('public.arena_chat_reminder()'::regprocedure);
  fixed := replace(def, 'saat 18:00-da', 'saat 22:30-da');
  IF fixed = def THEN RAISE EXCEPTION 'arena_chat_reminder text not found'; END IF;
  EXECUTE fixed;
END $do$;

SELECT cron.schedule('arena-chat-reminder', '30 17 * * *', $$SELECT public.arena_chat_reminder()$$);