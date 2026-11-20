CREATE TABLE public.game_medals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL UNIQUE CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
 reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 300),
 image_url text NOT NULL CHECK (char_length(image_url) <= 550000 AND image_url ~ '^data:image/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$'),
 sort_order integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.game_medals TO authenticated;
GRANT ALL ON public.game_medals TO service_role;
ALTER TABLE public.game_medals ENABLE ROW LEVEL SECURITY;
CREATE POLICY medals_read ON public.game_medals FOR SELECT TO authenticated USING (true);
CREATE POLICY medals_admin_insert ON public.game_medals FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY medals_admin_update ON public.game_medals FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY medals_admin_delete ON public.game_medals FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.player_medals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 medal_id uuid NOT NULL REFERENCES public.game_medals(id) ON DELETE CASCADE,
 awarded_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (user_id, medal_id)
);
GRANT SELECT, INSERT, DELETE ON public.player_medals TO authenticated;
GRANT ALL ON public.player_medals TO service_role;
ALTER TABLE public.player_medals ENABLE ROW LEVEL SECURITY;
CREATE POLICY player_medals_read ON public.player_medals FOR SELECT TO authenticated USING (true);
CREATE POLICY player_medals_admin_insert ON public.player_medals FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY player_medals_admin_delete ON public.player_medals FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE INDEX player_medals_user_idx ON public.player_medals (user_id, awarded_at DESC);