CREATE OR REPLACE FUNCTION public.system_notice_kind(_friend uuid, _body text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT CASE WHEN _friend IS NOT NULL THEN 'friend'
  WHEN _body LIKE '%auksionda % oyunçusuna % qızıla satdınız.' OR _body LIKE '%auksionda % oyunçusundan % qızıla aldınız.' THEN 'auction'
  WHEN _body LIKE '% sizə % müddətinə % banı verdi. Səbəb: %' THEN 'ban'
  WHEN _body LIKE 'Siz "%" əşyasını dükana % Qızıla satdınız.' THEN 'shop'
  WHEN _body LIKE '% göndərdiyiniz "%" əşyasını qəbul etdi.%' THEN 'transfer'
  ELSE 'other' END
$$;

CREATE OR REPLACE FUNCTION public.sell_item(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE paid integer; rate integer; catalog uuid; credit integer; title text;
BEGIN
 PERFORM public.assert_game_access();
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 DELETE FROM public.player_items WHERE id=_id AND user_id=auth.uid() AND NOT equipped AND NOT on_auction RETURNING price_paid,sell_percent,item_id INTO paid,rate,catalog;
 IF NOT FOUND THEN RAISE EXCEPTION 'Eşya satıla bilmədi'; END IF;
 credit:=(paid::bigint*rate/100)::integer;
 UPDATE public.profiles SET gold=gold+credit WHERE id=auth.uid();
 SELECT name INTO title FROM public.game_items WHERE id=catalog;
 INSERT INTO public.system_messages(user_id,body) VALUES(auth.uid(),'Siz "'||coalesce(title,'Əşya')||'" əşyasını dükana '||credit||' Qızıla satdınız.');
END $function$;

CREATE OR REPLACE FUNCTION public.notify_transfer_accepted() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE who text;
BEGIN
 SELECT login INTO who FROM public.profiles WHERE id=NEW.recipient_id;
 INSERT INTO public.system_messages(user_id,body) VALUES(NEW.sender_id,
  coalesce(who,'Oyunçu')||' göndərdiyiniz "'||NEW.name||CASE WHEN NEW.quantity>1 THEN ' ('||NEW.quantity||' ədəd)' ELSE '' END||'" əşyasını qəbul etdi.'
  ||CASE WHEN NEW.price>0 THEN ' Hesabınıza '||NEW.price||' Qızıl əlavə olundu.' ELSE '' END);
 RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION public.notify_transfer_accepted() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS notify_transfer_accepted ON public.item_transfers;
CREATE TRIGGER notify_transfer_accepted AFTER UPDATE OF status ON public.item_transfers FOR EACH ROW WHEN (OLD.status='pending' AND NEW.status='accepted') EXECUTE FUNCTION public.notify_transfer_accepted();