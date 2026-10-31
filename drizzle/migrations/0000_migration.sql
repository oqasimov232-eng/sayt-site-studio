CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  login text NOT NULL UNIQUE,
  name text NOT NULL DEFAULT '',
  gender text NOT NULL DEFAULT 'kisi',
  about text NOT NULL DEFAULT '',
  side text NOT NULL DEFAULT 'insan',
  referrer text,
  gold integer NOT NULL DEFAULT 100,
  brilliant integer NOT NULL DEFAULT 0,
  energy integer NOT NULL DEFAULT 50,
  level integer NOT NULL DEFAULT 1,
  exp integer NOT NULL DEFAULT 0,
  rank text NOT NULL DEFAULT 'Əsgər',
  damage_min integer NOT NULL DEFAULT 38,
  damage_max integer NOT NULL DEFAULT 44,
  hp integer NOT NULL DEFAULT 79,
  defense integer NOT NULL DEFAULT 29,
  crit integer NOT NULL DEFAULT 55,
  anti_crit integer NOT NULL DEFAULT 55,
  dodge integer NOT NULL DEFAULT 55,
  anti_dodge integer NOT NULL DEFAULT 55,
  wins integer NOT NULL DEFAULT 0,
  losses integer NOT NULL DEFAULT 0,
  draws integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players can view profiles" ON public.profiles FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m jsonb := NEW.raw_user_meta_data;
BEGIN
  INSERT INTO public.profiles (id, login, name, gender, about, side, referrer)
  VALUES (
    NEW.id,
    left(coalesce(nullif(m->>'login',''), split_part(NEW.email,'@',1) || '_' || substr(NEW.id::text,1,4)), 15),
    left(coalesce(m->>'name',''), 15),
    CASE WHEN m->>'gender' = 'xanim' THEN 'xanim' ELSE 'kisi' END,
    left(coalesce(m->>'about',''), 200),
    CASE WHEN m->>'side' = 'vampir' THEN 'vampir' ELSE 'insan' END,
    nullif(left(coalesce(m->>'referrer',''), 15), '')
  );
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.login_available(_login text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.profiles WHERE lower(login) = lower(_login));
$$;
GRANT EXECUTE ON FUNCTION public.login_available(text) TO anon, authenticated;