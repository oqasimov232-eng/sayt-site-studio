CREATE TABLE public.game_visual_products (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL CHECK(kind IN ('gift','avatar')), image_url text NOT NULL CHECK(length(image_url)<=550000 AND image_url ~ '^data:image/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$'), price_brilliant integer NOT NULL CHECK(price_brilliant>0 AND price_brilliant<=100000000), in_shop boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT,UPDATE ON public.game_visual_products TO authenticated;
GRANT ALL ON public.game_visual_products TO service_role;
ALTER TABLE public.game_visual_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY visual_read ON public.game_visual_products FOR SELECT TO authenticated USING(true);
CREATE POLICY visual_insert ON public.game_visual_products FOR INSERT TO authenticated WITH CHECK(public.has_role(auth.uid(),'admin'));
CREATE POLICY visual_update ON public.game_visual_products FOR UPDATE TO authenticated USING(public.has_role(auth.uid(),'admin')) WITH CHECK(public.has_role(auth.uid(),'admin'));
CREATE TABLE public.player_gifts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sender_id uuid NOT NULL REFERENCES public.profiles(id), recipient_id uuid NOT NULL REFERENCES public.profiles(id), product_id uuid NOT NULL REFERENCES public.game_visual_products(id), image_url text NOT NULL, note text NOT NULL DEFAULT '' CHECK(length(note)<=1000), price_paid integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.player_gifts TO authenticated;
GRANT ALL ON public.player_gifts TO service_role;
ALTER TABLE public.player_gifts ENABLE ROW LEVEL SECURITY;
CREATE POLICY gifts_read ON public.player_gifts FOR SELECT TO authenticated USING(true);
CREATE INDEX gifts_recipient ON public.player_gifts(recipient_id,created_at DESC);
CREATE TABLE public.player_avatars (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id), product_id uuid NOT NULL REFERENCES public.game_visual_products(id), image_url text NOT NULL, price_paid integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.player_avatars TO authenticated;
GRANT ALL ON public.player_avatars TO service_role;
ALTER TABLE public.player_avatars ENABLE ROW LEVEL SECURITY;
CREATE POLICY avatars_read ON public.player_avatars FOR SELECT TO authenticated USING(true);
CREATE OR REPLACE FUNCTION public.buy_energy(_amount integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.profiles; cost integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF _amount IS NULL OR _amount NOT IN (25,50) THEN RAISE EXCEPTION 'Enerji paketini seçin'; END IF;
 cost:=CASE _amount WHEN 25 THEN 7 ELSE 15 END;
 SELECT * INTO p FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
 PERFORM public.regen_energy(p.id);
 SELECT * INTO p FROM public.profiles WHERE id=auth.uid();
 IF p.energy>10 THEN RAISE EXCEPTION 'Sizin 10-dan çox enerjiniz var.'; END IF;
 IF p.brilliant<cost THEN RAISE EXCEPTION 'Brilliant kifayət etmir'; END IF;
 UPDATE public.profiles SET brilliant=brilliant-cost, energy=energy+_amount, energy_at=now() WHERE id=p.id;
END $$;
CREATE OR REPLACE FUNCTION public.send_gift(_gift_id uuid,_target_login text,_note text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.profiles; target public.profiles; product public.game_visual_products; gift uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF _note IS NULL OR length(_note)>1000 OR _target_login IS NULL OR length(_target_login)>15 THEN RAISE EXCEPTION 'Məlumatları yoxlayın'; END IF;
 SELECT * INTO p FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
 SELECT * INTO target FROM public.profiles WHERE lower(login)=lower(trim(_target_login));
 IF target.id IS NULL THEN RAISE EXCEPTION 'Ləqəb tapılmadı'; END IF;
 SELECT * INTO product FROM public.game_visual_products WHERE id=_gift_id AND kind='gift' AND in_shop FOR SHARE;
 IF product.id IS NULL THEN RAISE EXCEPTION 'Hədiyyə tapılmadı'; END IF;
 IF p.brilliant<product.price_brilliant THEN RAISE EXCEPTION 'Brilliant kifayət etmir'; END IF;
 UPDATE public.profiles SET brilliant=brilliant-product.price_brilliant WHERE id=p.id;
 INSERT INTO public.player_gifts(sender_id,recipient_id,product_id,image_url,note,price_paid) VALUES(p.id,target.id,product.id,product.image_url,trim(_note),product.price_brilliant) RETURNING id INTO gift;
 INSERT INTO public.system_messages(user_id,body) VALUES(p.id,'Siz '||target.login||' adlı oyunçuya hədiyyə verdiniz.'),(target.id,p.login||' sizə hədiyyə verdi! Ürək sözü: '||trim(_note));
 RETURN gift;
END $$;
CREATE OR REPLACE FUNCTION public.buy_avatar(_avatar_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.profiles; product public.game_visual_products;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 SELECT * INTO p FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
 SELECT * INTO product FROM public.game_visual_products WHERE id=_avatar_id AND kind='avatar' AND in_shop FOR SHARE;
 IF product.id IS NULL THEN RAISE EXCEPTION 'Avatar tapılmadı'; END IF;
 IF EXISTS(SELECT 1 FROM public.player_avatars WHERE user_id=p.id AND product_id=product.id) THEN RAISE EXCEPTION 'Bu avatar artıq aktivdir'; END IF;
 IF p.brilliant<product.price_brilliant THEN RAISE EXCEPTION 'Brilliant kifayət etmir'; END IF;
 UPDATE public.profiles SET brilliant=brilliant-product.price_brilliant WHERE id=p.id;
 INSERT INTO public.player_avatars(user_id,product_id,image_url,price_paid) VALUES(p.id,product.id,product.image_url,product.price_brilliant) ON CONFLICT(user_id) DO UPDATE SET product_id=excluded.product_id,image_url=excluded.image_url,price_paid=excluded.price_paid,created_at=now();
END $$;
CREATE OR REPLACE FUNCTION public.remove_avatar() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 DELETE FROM public.player_avatars WHERE user_id=auth.uid();
END $$;
REVOKE ALL ON FUNCTION public.buy_energy(integer),public.send_gift(uuid,text,text),public.buy_avatar(uuid),public.remove_avatar() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.buy_energy(integer),public.send_gift(uuid,text,text),public.buy_avatar(uuid),public.remove_avatar() TO authenticated;