CREATE TABLE public.system_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX system_messages_user_idx ON public.system_messages(user_id, created_at DESC);
GRANT SELECT, DELETE ON public.system_messages TO authenticated;
GRANT ALL ON public.system_messages TO service_role;
ALTER TABLE public.system_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY sysmsg_read ON public.system_messages FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY sysmsg_delete ON public.system_messages FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.mark_system_read() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.system_messages SET is_read = true WHERE user_id = auth.uid() AND NOT is_read;
$$;
REVOKE EXECUTE ON FUNCTION public.mark_system_read() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.mark_system_read() TO authenticated;

CREATE OR REPLACE FUNCTION public.item_trade_message() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE nick text; iname text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT login INTO nick FROM public.profiles WHERE id = NEW.user_id;
    SELECT name INTO iname FROM public.game_items WHERE id = NEW.item_id;
    INSERT INTO public.system_messages(user_id, body) VALUES (NEW.user_id, nick || ', siz "' || iname || '" eşyasını ' || NEW.price_paid || ' qızıla aldınız.');
    RETURN NEW;
  ELSE
    SELECT login INTO nick FROM public.profiles WHERE id = OLD.user_id;
    IF nick IS NULL THEN RETURN OLD; END IF;
    SELECT name INTO iname FROM public.game_items WHERE id = OLD.item_id;
    INSERT INTO public.system_messages(user_id, body) VALUES (OLD.user_id, nick || ', siz "' || iname || '" eşyasını ' || (OLD.price_paid / 2) || ' qızıla satdınız.');
    RETURN OLD;
  END IF;
END $$;
CREATE TRIGGER player_items_trade_msg AFTER INSERT OR DELETE ON public.player_items FOR EACH ROW EXECUTE FUNCTION public.item_trade_message();