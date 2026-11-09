CREATE OR REPLACE FUNCTION public.send_gift(_gift_id uuid,_target_login text,_note text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.profiles; target public.profiles; product public.game_visual_products; gift uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF _note IS NULL OR length(_note)>1000 OR _target_login IS NULL OR length(_target_login)>15 THEN RAISE EXCEPTION 'Məlumatları yoxlayın'; END IF;
 SELECT * INTO p FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
 SELECT * INTO target FROM public.profiles WHERE lower(login)=lower(trim(_target_login));
 IF target.id IS NULL THEN RAISE EXCEPTION 'Ləqəb tapılmadı'; END IF;
 IF target.id=p.id THEN RAISE EXCEPTION 'Özünüzə hədiyyə verə bilməzsiniz'; END IF;
 SELECT * INTO product FROM public.game_visual_products WHERE id=_gift_id AND kind='gift' AND in_shop FOR SHARE;
 IF product.id IS NULL THEN RAISE EXCEPTION 'Hədiyyə tapılmadı'; END IF;
 IF p.brilliant<product.price_brilliant THEN RAISE EXCEPTION 'Brilliant kifayət etmir'; END IF;
 UPDATE public.profiles SET brilliant=brilliant-product.price_brilliant WHERE id=p.id;
 INSERT INTO public.player_gifts(sender_id,recipient_id,product_id,image_url,note,price_paid) VALUES(p.id,target.id,product.id,product.image_url,trim(_note),product.price_brilliant) RETURNING id INTO gift;
 INSERT INTO public.system_messages(user_id,body) VALUES(p.id,'Siz '||target.login||' adlı oyunçuya hədiyyə verdiniz.'),(target.id,p.login||' sizə hədiyyə verdi! Ürək sözü: '||trim(_note));
 RETURN gift;
END $$;
CREATE OR REPLACE FUNCTION public.delete_my_gift(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 DELETE FROM public.player_gifts WHERE id=_id AND recipient_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Hədiyyə tapılmadı'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.delete_my_gift(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.delete_my_gift(uuid) TO authenticated;