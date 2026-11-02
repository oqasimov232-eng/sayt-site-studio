CREATE TABLE public.game_mobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  level integer NOT NULL DEFAULT 1,
  hp integer NOT NULL DEFAULT 0,
  defense integer NOT NULL DEFAULT 0,
  damage_min integer NOT NULL DEFAULT 0,
  damage_max integer NOT NULL DEFAULT 0,
  crit integer NOT NULL DEFAULT 0,
  dodge integer NOT NULL DEFAULT 0,
  anti_crit integer NOT NULL DEFAULT 0,
  anti_dodge integer NOT NULL DEFAULT 0,
  image_url text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.game_mobs TO authenticated;
GRANT ALL ON public.game_mobs TO service_role;
ALTER TABLE public.game_mobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY mobs_read ON public.game_mobs FOR SELECT TO authenticated USING (true);
CREATE POLICY mobs_admin_insert ON public.game_mobs FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY mobs_admin_update ON public.game_mobs FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY mobs_admin_delete ON public.game_mobs FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));