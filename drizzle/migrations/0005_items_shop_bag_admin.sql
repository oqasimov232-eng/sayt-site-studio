CREATE TYPE public.app_role AS ENUM ('admin', 'user');
CREATE TABLE public.user_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, role public.app_role NOT NULL, UNIQUE (user_id, role));
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY roles_read_own ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;

CREATE OR REPLACE FUNCTION public.grant_admin_nick() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF lower(NEW.login) = 'admin' THEN INSERT INTO public.user_roles(user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER profiles_grant_admin AFTER INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.grant_admin_nick();
INSERT INTO public.user_roles(user_id, role) SELECT id, 'admin' FROM public.profiles WHERE lower(login) = 'admin' ON CONFLICT DO NOTHING;

CREATE TABLE public.game_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slot text NOT NULL CHECK (slot IN ('helmet','armor','sword','amulet','ring','belt','gloves','boots')),
  level integer NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 30),
  price_gold integer NOT NULL DEFAULT 0 CHECK (price_gold >= 0),
  damage_min integer NOT NULL DEFAULT 0, damage_max integer NOT NULL DEFAULT 0,
  hp integer NOT NULL DEFAULT 0, defense integer NOT NULL DEFAULT 0,
  crit integer NOT NULL DEFAULT 0, anti_crit integer NOT NULL DEFAULT 0,
  dodge integer NOT NULL DEFAULT 0, anti_dodge integer NOT NULL DEFAULT 0,
  icon_url text NOT NULL DEFAULT '', layer_url text NOT NULL DEFAULT '',
  layer_x integer NOT NULL DEFAULT 0, layer_y integer NOT NULL DEFAULT 0, layer_scale integer NOT NULL DEFAULT 100,
  in_shop boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.game_items TO authenticated;
GRANT ALL ON public.game_items TO service_role;
ALTER TABLE public.game_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY items_read ON public.game_items FOR SELECT TO authenticated USING (true);
CREATE POLICY items_admin_insert ON public.game_items FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY items_admin_update ON public.game_items FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY items_admin_delete ON public.game_items FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.player_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.game_items(id) ON DELETE CASCADE,
  equipped boolean NOT NULL DEFAULT false,
  price_paid integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX player_items_user_idx ON public.player_items(user_id);
GRANT SELECT ON public.player_items TO authenticated;
GRANT ALL ON public.player_items TO service_role;
ALTER TABLE public.player_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY player_items_read ON public.player_items FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.buy_item(_item uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE it public.game_items; lvl int; g int; cnt int;
BEGIN
  SELECT * INTO it FROM public.game_items WHERE id = _item AND in_shop;
  IF NOT FOUND THEN RAISE EXCEPTION 'Eşya tapılmadı'; END IF;
  SELECT level, gold INTO lvl, g FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF it.level < lvl - 1 OR it.level > lvl + 1 THEN RAISE EXCEPTION 'Bu eşya sizin mərhələyə uyğun deyil'; END IF;
  IF g < it.price_gold THEN RAISE EXCEPTION 'Qızıl kifayət etmir'; END IF;
  SELECT count(*) INTO cnt FROM public.player_items WHERE user_id = auth.uid() AND NOT equipped;
  IF cnt >= 24 THEN RAISE EXCEPTION 'Çanta doludur (24)'; END IF;
  UPDATE public.profiles SET gold = gold - it.price_gold WHERE id = auth.uid();
  INSERT INTO public.player_items(user_id, item_id, price_paid) VALUES (auth.uid(), _item, it.price_gold);
END $$;

CREATE OR REPLACE FUNCTION public.sell_item(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE paid int;
BEGIN
  DELETE FROM public.player_items WHERE id = _id AND user_id = auth.uid() AND NOT equipped RETURNING price_paid INTO paid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Eşya satıla bilmədi'; END IF;
  UPDATE public.profiles SET gold = gold + paid / 2 WHERE id = auth.uid();
END $$;

CREATE OR REPLACE FUNCTION public.equip_item(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s text; ilvl int; plvl int;
BEGIN
  SELECT gi.slot, gi.level INTO s, ilvl FROM public.player_items pi JOIN public.game_items gi ON gi.id = pi.item_id WHERE pi.id = _id AND pi.user_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Eşya tapılmadı'; END IF;
  SELECT level INTO plvl FROM public.profiles WHERE id = auth.uid();
  IF ilvl > plvl + 1 THEN RAISE EXCEPTION 'Mərhələniz kifayət etmir'; END IF;
  UPDATE public.player_items pi SET equipped = false FROM public.game_items gi WHERE gi.id = pi.item_id AND pi.user_id = auth.uid() AND pi.equipped AND gi.slot = s;
  UPDATE public.player_items SET equipped = true WHERE id = _id;
END $$;

CREATE OR REPLACE FUNCTION public.unequip_item(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (SELECT count(*) FROM public.player_items WHERE user_id = auth.uid() AND NOT equipped) >= 24 THEN RAISE EXCEPTION 'Çanta doludur (24)'; END IF;
  UPDATE public.player_items SET equipped = false WHERE id = _id AND user_id = auth.uid();
END $$;

REVOKE EXECUTE ON FUNCTION public.buy_item(uuid), public.sell_item(uuid), public.equip_item(uuid), public.unequip_item(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.buy_item(uuid), public.sell_item(uuid), public.equip_item(uuid), public.unequip_item(uuid) TO authenticated;

CREATE POLICY item_images_read ON storage.objects FOR SELECT USING (bucket_id = 'item-images');
CREATE POLICY item_images_admin_write ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'item-images' AND public.has_role(auth.uid(), 'admin'));
CREATE POLICY item_images_admin_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'item-images' AND public.has_role(auth.uid(), 'admin'));