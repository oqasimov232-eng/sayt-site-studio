CREATE TABLE public.bank_deposits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan text NOT NULL,
  amount integer NOT NULL,
  percent integer NOT NULL,
  profit integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  matures_at timestamptz NOT NULL,
  withdrawn_at timestamptz
);
GRANT SELECT ON public.bank_deposits TO authenticated;
GRANT ALL ON public.bank_deposits TO service_role;
ALTER TABLE public.bank_deposits ENABLE ROW LEVEL SECURITY;
CREATE POLICY bank_read ON public.bank_deposits FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.bank_deposit(_plan text, _amount integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d int; p int; g int; nm text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
  IF _amount IS NULL OR _amount < 100 OR _amount > 1000000 THEN RAISE EXCEPTION 'Məbləğ 100 - 1 000 000 arası olmalıdır'; END IF;
  CASE _plan
    WHEN 'ani' THEN d:=1; p:=1; nm:='Ani Qazanc';
    WHEN 'serfeli' THEN d:=3; p:=4; nm:='Sərfəli Qazanc';
    WHEN 'normal' THEN d:=7; p:=10; nm:='Normal Qazanc';
    WHEN 'tesadufi' THEN d:=15; p:=1 + floor(random()*50)::int; nm:='Təsadüfü Qazanc';
    WHEN 'yuksek' THEN d:=30; p:=50; nm:='Yüksək Qazanc';
    ELSE RAISE EXCEPTION 'Yanlış bölmə';
  END CASE;
  IF EXISTS (SELECT 1 FROM bank_deposits WHERE user_id=auth.uid() AND withdrawn_at IS NULL) THEN
    RAISE EXCEPTION 'Sizin bankda artıq qızılınız var'; END IF;
  SELECT gold INTO g FROM profiles WHERE id=auth.uid() FOR UPDATE;
  IF g < _amount THEN RAISE EXCEPTION 'Kifayət qədər qızılınız yoxdur'; END IF;
  UPDATE profiles SET gold = gold - _amount WHERE id=auth.uid();
  INSERT INTO bank_deposits(user_id,plan,amount,percent,profit,matures_at)
    VALUES (auth.uid(), _plan, _amount, p, (_amount::bigint*p/100)::int, now() + make_interval(days => d));
  INSERT INTO system_messages(user_id, body) VALUES (auth.uid(), 'Siz banka ' || _amount || ' qızıl qoydunuz (' || nm || ', ' || d || ' gün).');
END $$;

CREATE OR REPLACE FUNCTION public.bank_withdraw(_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r bank_deposits%ROWTYPE;
BEGIN
  SELECT * INTO r FROM bank_deposits WHERE id=_id AND user_id=auth.uid() AND withdrawn_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Əmanət tapılmadı'; END IF;
  IF r.matures_at > now() THEN RAISE EXCEPTION 'Vaxt hələ bitməyib'; END IF;
  UPDATE bank_deposits SET withdrawn_at=now() WHERE id=_id;
  UPDATE profiles SET gold = gold + r.amount + r.profit WHERE id=auth.uid();
  INSERT INTO system_messages(user_id, body) VALUES (auth.uid(), 'Siz bankdan ' || (r.amount + r.profit) || ' qızıl götürdünüz (qazanc: ' || r.profit || ').');
END $$;
REVOKE EXECUTE ON FUNCTION public.bank_deposit(text,integer), public.bank_withdraw(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.bank_deposit(text,integer), public.bank_withdraw(uuid) TO authenticated;