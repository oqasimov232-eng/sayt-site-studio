CREATE OR REPLACE FUNCTION public.item_trade_message() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE nick text; iname text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.rarity = 'normal' THEN
      SELECT login INTO nick FROM public.profiles WHERE id = NEW.user_id;
      SELECT name INTO iname FROM public.game_items WHERE id = NEW.item_id;
      INSERT INTO public.system_messages(user_id, body) VALUES (NEW.user_id, nick || ', siz "' || iname || '" eşyasını ' || NEW.price_paid || ' qızıla aldınız.');
    END IF;
    RETURN NEW;
  END IF;
  RETURN OLD;
END $$;

DROP FUNCTION IF EXISTS public.start_mob_battle(uuid);
CREATE FUNCTION public.start_mob_battle(_mob uuid, _any_level boolean DEFAULT false) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b uuid; m game_mobs; e int; lvl int; s record;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
  PERFORM 1 FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
  SELECT id INTO b FROM mob_battles WHERE user_id=auth.uid() AND status='active' LIMIT 1;
  IF b IS NOT NULL THEN RETURN b; END IF;
  SELECT * INTO m FROM game_mobs WHERE id=_mob;
  IF m.id IS NULL THEN RAISE EXCEPTION 'Mob tapılmadı'; END IF;
  PERFORM regen_energy(auth.uid());
  SELECT energy, level INTO e, lvl FROM profiles WHERE id=auth.uid() FOR UPDATE;
  IF NOT _any_level AND (m.level < lvl-1 OR m.level > lvl+1) THEN RAISE EXCEPTION 'Bu mob sizin mərhələyə uyğun deyil'; END IF;
  IF e < 1 THEN RAISE EXCEPTION 'Sizin enerji tükənib, gözləyin'; END IF;
  UPDATE profiles SET energy=energy-1, energy_at = CASE WHEN energy>=50 THEN now() ELSE energy_at END WHERE id=auth.uid();
  SELECT * INTO s FROM player_battle_stats(auth.uid());
  INSERT INTO mob_battles(user_id,mob_id,player_hp,player_max,mob_hp,mob_max) VALUES(auth.uid(),m.id,greatest(s.hp,1),greatest(s.hp,1),greatest(m.hp,1),greatest(m.hp,1)) RETURNING id INTO b;
  RETURN b;
END $$;
REVOKE EXECUTE ON FUNCTION public.start_mob_battle(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_mob_battle(uuid, boolean) TO authenticated;

CREATE TABLE public.chat_reports(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL,
  channel text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, DELETE ON public.chat_reports TO authenticated;
GRANT ALL ON public.chat_reports TO service_role;
ALTER TABLE public.chat_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read reports" ON public.chat_reports FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins delete reports" ON public.chat_reports FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE OR REPLACE FUNCTION public.report_chat_message(_id uuid, _channel text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE lvl int; t uuid; b text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
  SELECT level INTO lvl FROM profiles WHERE id=auth.uid();
  IF coalesce(lvl,0) < 5 THEN RAISE EXCEPTION 'Şikayət etmək üçün minimum 5 lvl olmalısınız'; END IF;
  IF _channel = 'clan' THEN
    SELECT c.user_id, c.body INTO t, b FROM clan_chat_messages c JOIN clan_members cm ON cm.clan_id=c.clan_id AND cm.user_id=auth.uid() WHERE c.id=_id;
  ELSE
    SELECT user_id, body INTO t, b FROM chat_messages WHERE id=_id;
  END IF;
  IF t IS NULL THEN RAISE EXCEPTION 'Mesaj tapılmadı'; END IF;
  IF t = auth.uid() THEN RAISE EXCEPTION 'Özünüzə şikayət edə bilməzsiniz'; END IF;
  IF EXISTS (SELECT 1 FROM chat_reports WHERE reporter_id=auth.uid() AND target_id=t AND body=b) THEN RAISE EXCEPTION 'Bu mesaja artıq şikayət etmisiniz'; END IF;
  INSERT INTO chat_reports(reporter_id,target_id,body,channel) VALUES(auth.uid(),t,b,CASE WHEN _channel='clan' THEN 'clan' ELSE 'general' END);
END $$;
REVOKE EXECUTE ON FUNCTION public.report_chat_message(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_chat_message(uuid,text) TO authenticated;