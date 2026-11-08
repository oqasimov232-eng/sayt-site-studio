CREATE TABLE public.game_smileys (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 code text NOT NULL UNIQUE CHECK (char_length(code) BETWEEN 1 AND 60 AND code = btrim(code) AND code !~ '[[:space:]]'),
 category text NOT NULL CHECK (char_length(btrim(category)) BETWEEN 1 AND 60),
 image_url text NOT NULL CHECK (char_length(image_url) <= 550000 AND image_url ~ '^data:image/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$'),
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.game_smileys TO authenticated;
GRANT ALL ON public.game_smileys TO service_role;
ALTER TABLE public.game_smileys ENABLE ROW LEVEL SECURITY;
CREATE POLICY smileys_read ON public.game_smileys FOR SELECT TO authenticated USING (true);
CREATE POLICY smileys_admin_insert ON public.game_smileys FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY smileys_admin_update ON public.game_smileys FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY smileys_admin_delete ON public.game_smileys FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));