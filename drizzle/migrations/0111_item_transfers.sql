CREATE TABLE public.item_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  owned_id uuid NOT NULL,
  name text NOT NULL,
  icon_url text NOT NULL,
  rarity text NOT NULL,
  price integer NOT NULL DEFAULT 0 CHECK (price >= 0),
  bound boolean NOT NULL DEFAULT false,
  sender_paid boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '300 seconds'
);
GRANT SELECT ON public.item_transfers TO authenticated;
GRANT ALL ON public.item_transfers TO service_role;
ALTER TABLE public.item_transfers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own transfers" ON public.item_transfers FOR SELECT TO authenticated USING (auth.uid() = sender_id OR auth.uid() = recipient_id);
CREATE INDEX item_transfers_pending ON public.item_transfers(recipient_id, status);
CREATE INDEX item_transfers_sender ON public.item_transfers(sender_id, status);

CREATE OR REPLACE FUNCTION public.item_transfer_close(_t public.item_transfers, _status text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  PERFORM set_config('app.auction','1',true);
  UPDATE public.player_items SET on_auction=false WHERE id=_t.owned_id;
  IF _t.sender_paid THEN UPDATE public.profiles SET brilliant=brilliant+10 WHERE id=_t.sender_id; END IF;
  UPDATE public.item_transfers SET status=_status WHERE id=_t.id;
END $$;
REVOKE ALL ON FUNCTION public.item_transfer_close(public.item_transfers, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.item_transfer_action(_action text, _id uuid DEFAULT NULL, _target uuid DEFAULT NULL, _owned uuid DEFAULT NULL, _price integer DEFAULT 0, _unbind boolean DEFAULT false) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE me uuid := auth.uid(); t public.item_transfers; it record; pr public.profiles;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Daxil olun'; END IF;
  FOR t IN SELECT * FROM public.item_transfers WHERE status='pending' AND expires_at<now() AND (sender_id=me OR recipient_id=me) FOR UPDATE LOOP
    PERFORM public.item_transfer_close(t,'expired');
  END LOOP;
  IF _action='refresh' THEN RETURN; END IF;
  IF _action='send' THEN
    IF _target IS NULL OR _target=me THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
    IF coalesce(_price,0)<0 OR _price>1000000000 THEN RAISE EXCEPTION 'Qiymət düzgün deyil'; END IF;
    IF EXISTS(SELECT 1 FROM public.item_transfers WHERE sender_id=me AND status='pending') THEN RAISE EXCEPTION 'Əvvəlki göndərişin cavabını gözləyin'; END IF;
    SELECT * INTO pr FROM public.profiles WHERE id=me FOR UPDATE;
    SELECT pi.id, pi.equipped, pi.on_auction, pi.bound_to, pi.rarity, gi.name, gi.icon_url INTO it FROM public.player_items pi JOIN public.game_items gi ON gi.id=pi.item_id WHERE pi.id=_owned AND pi.user_id=me FOR UPDATE OF pi;
    IF it.id IS NULL THEN RAISE EXCEPTION 'Eşya tapılmadı'; END IF;
    IF it.equipped THEN RAISE EXCEPTION 'Geyinilmiş eşyanı göndərmək olmaz'; END IF;
    IF it.on_auction THEN RAISE EXCEPTION 'Bu eşya artıq təklifdədir'; END IF;
    IF it.bound_to IS NOT NULL AND _unbind THEN
      IF pr.brilliant<10 THEN RAISE EXCEPTION 'Kifayət qədər Brilliant yoxdur'; END IF;
      UPDATE public.profiles SET brilliant=brilliant-10 WHERE id=me;
    END IF;
    PERFORM set_config('app.auction','1',true);
    UPDATE public.player_items SET on_auction=true WHERE id=it.id;
    INSERT INTO public.item_transfers(sender_id,recipient_id,owned_id,name,icon_url,rarity,price,bound,sender_paid)
      VALUES (me,_target,it.id,it.name,it.icon_url,it.rarity,coalesce(_price,0),it.bound_to IS NOT NULL,it.bound_to IS NOT NULL AND _unbind);
    RETURN;
  END IF;
  SELECT * INTO t FROM public.item_transfers WHERE id=_id AND status='pending' FOR UPDATE;
  IF t.id IS NULL THEN RAISE EXCEPTION 'Təklif artıq qüvvədə deyil'; END IF;
  IF _action='cancel' AND t.sender_id=me THEN PERFORM public.item_transfer_close(t,'cancelled'); RETURN; END IF;
  IF _action='decline' AND t.recipient_id=me THEN PERFORM public.item_transfer_close(t,'declined'); RETURN; END IF;
  IF _action='accept' AND t.recipient_id=me THEN
    PERFORM 1 FROM public.profiles WHERE id IN (t.sender_id,me) ORDER BY id FOR UPDATE;
    SELECT * INTO pr FROM public.profiles WHERE id=me;
    IF pr.gold<t.price THEN RAISE EXCEPTION 'Kifayət qədər Qızıl yoxdur'; END IF;
    IF t.bound AND NOT t.sender_paid AND pr.brilliant<10 THEN RAISE EXCEPTION 'Məxsusluğu silmək üçün 10 Brilliant lazımdır'; END IF;
    UPDATE public.profiles SET gold=gold-t.price, brilliant=brilliant-(CASE WHEN t.bound AND NOT t.sender_paid THEN 10 ELSE 0 END) WHERE id=me;
    UPDATE public.profiles SET gold=gold+t.price WHERE id=t.sender_id;
    PERFORM set_config('app.auction','1',true);
    UPDATE public.player_items SET user_id=me, on_auction=false, equipped=false, bound_to=NULL, bagged_at=now() WHERE id=t.owned_id;
    UPDATE public.item_transfers SET status='accepted' WHERE id=t.id;
    RETURN;
  END IF;
  RAISE EXCEPTION 'Əməliyyat mümkün deyil';
END $$;
REVOKE ALL ON FUNCTION public.item_transfer_action(text,uuid,uuid,uuid,integer,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.item_transfer_action(text,uuid,uuid,uuid,integer,boolean) TO authenticated;