CREATE TABLE public.game_announcements(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1500),
  active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.game_announcements TO authenticated;
GRANT ALL ON public.game_announcements TO service_role;
ALTER TABLE public.game_announcements ENABLE ROW LEVEL SECURITY;
CREATE POLICY game_announcements_active ON public.game_announcements FOR SELECT TO authenticated USING (active);
CREATE INDEX game_announcements_active_time ON public.game_announcements(created_at DESC) WHERE active;

CREATE TABLE public.game_announcement_reads(
  announcement_id uuid NOT NULL REFERENCES public.game_announcements(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (announcement_id, user_id)
);
GRANT SELECT ON public.game_announcement_reads TO authenticated;
GRANT ALL ON public.game_announcement_reads TO service_role;
ALTER TABLE public.game_announcement_reads ENABLE ROW LEVEL SECURITY;
CREATE POLICY game_announcement_reads_own ON public.game_announcement_reads FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE FUNCTION public.announcement_current() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', a.id, 'body', a.body)
  FROM public.game_announcements a
  WHERE a.active AND auth.uid() IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.game_announcement_reads r WHERE r.announcement_id = a.id AND r.user_id = auth.uid())
  ORDER BY a.created_at DESC LIMIT 1
$$;

CREATE FUNCTION public.announcement_mark_read(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
  INSERT INTO public.game_announcement_reads(announcement_id, user_id)
  SELECT a.id, uid FROM public.game_announcements a WHERE a.id = _id
  ON CONFLICT DO NOTHING;
END $$;

CREATE FUNCTION public.admin_announcement_set(_body text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); txt text := btrim(coalesce(_body, '')); new_id uuid;
BEGIN
  IF uid IS NULL OR NOT public.has_role(uid, 'admin') THEN RAISE EXCEPTION 'Yalnız admin'; END IF;
  IF char_length(txt) > 1500 THEN RAISE EXCEPTION 'Mətn 1500 simvoldan uzun ola bilməz'; END IF;
  UPDATE public.game_announcements SET active = false WHERE active;
  IF txt = '' THEN RETURN NULL; END IF;
  INSERT INTO public.game_announcements(body, created_by) VALUES (txt, uid) RETURNING id INTO new_id;
  RETURN new_id;
END $$;

REVOKE ALL ON FUNCTION public.announcement_current() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.announcement_mark_read(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_announcement_set(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.announcement_current() TO authenticated;
GRANT EXECUTE ON FUNCTION public.announcement_mark_read(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_announcement_set(text) TO authenticated;