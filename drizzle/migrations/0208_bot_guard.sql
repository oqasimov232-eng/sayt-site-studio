ALTER TABLE public.mob_confirmation_state ADD COLUMN fails integer NOT NULL DEFAULT 0;

CREATE TABLE public.bot_activity (
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 kind text NOT NULL,
 last_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 gaps integer[] NOT NULL DEFAULT '{}',
 PRIMARY KEY (user_id, kind)
);
GRANT ALL ON public.bot_activity TO service_role;
ALTER TABLE public.bot_activity ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.bot_suspicions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 note text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX bot_suspicions_user_idx ON public.bot_suspicions(user_id, created_at DESC);
GRANT SELECT ON public.bot_suspicions TO authenticated;
GRANT ALL ON public.bot_suspicions TO service_role;
ALTER TABLE public.bot_suspicions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read bot suspicions" ON public.bot_suspicions FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- All nine digits are offered, so a blind guess succeeds once in nine.
CREATE OR REPLACE FUNCTION public.rotate_mob_confirmation(_user uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 UPDATE public.mob_confirmation_state SET challenge_id=gen_random_uuid(), target=1+floor(random()*9)::integer,
  choices=(SELECT jsonb_agg(n ORDER BY n) FROM generate_series(1,9) n) WHERE user_id=_user;
END $$;

-- The digit is drawn as jittered strokes, so the answer is never sent as text.
CREATE FUNCTION public.confirmation_digit_svg(_n integer) RETURNS text
LANGUAGE plpgsql VOLATILE SET search_path = public AS $$
DECLARE segs text := (ARRAY['bc','abged','abgcd','fgbc','afgcd','afgedc','abc','abcdefg','abcdfg'])[_n];
 dx numeric := (random()*12-6)::numeric; dy numeric := (random()*6-3)::numeric; sk numeric := (random()*0.24-0.12)::numeric; body text;
BEGIN
 SELECT string_agg(format('<line x1="%s" y1="%s" x2="%s" y2="%s"/>',
   round(x1+dx+sk*y1+(random()*3-1.5)::numeric,1), round(y1+dy+(random()*3-1.5)::numeric,1),
   round(x2+dx+sk*y2+(random()*3-1.5)::numeric,1), round(y2+dy+(random()*3-1.5)::numeric,1)), '' ORDER BY random()) INTO body
 FROM (
  SELECT s.x1::numeric, s.y1::numeric, s.x2::numeric, s.y2::numeric
   FROM (VALUES ('a',16,12,36,12),('b',36,12,36,35),('c',36,35,36,58),('d',16,58,36,58),('e',16,35,16,58),('f',16,12,16,35),('g',16,35,36,35)) s(k,x1,y1,x2,y2)
   WHERE position(s.k IN segs) > 0
  UNION ALL
  SELECT p.px, p.py, p.px+(random()*6-3)::numeric, p.py+(random()*6-3)::numeric
   FROM (SELECT (4+random()*44)::numeric px, (4+random()*62)::numeric py FROM generate_series(1,5)) p
 ) l;
 RETURN '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 52 70" width="52" height="70" stroke="#2b2118" stroke-width="4" stroke-linecap="round" fill="none">' || body || '</svg>';
END $$;
REVOKE ALL ON FUNCTION public.confirmation_digit_svg(integer) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.read_mob_confirmation() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.mob_confirmation_state;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Hesaba daxil olun.'; END IF;
 SELECT * INTO s FROM public.mob_confirmation_state WHERE user_id=auth.uid();
 IF NOT FOUND OR s.wins<50 THEN RETURN jsonb_build_object('required',false); END IF;
 RETURN jsonb_build_object('required',true,'id',s.challenge_id,'image',public.confirmation_digit_svg(s.target),'choices',s.choices,'retry_seconds',greatest(0,ceil(extract(epoch FROM s.retry_at-clock_timestamp()))::integer));
END $$;

CREATE FUNCTION public.bot_flag(_uid uuid, _note text, _block boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 INSERT INTO public.bot_suspicions(user_id, note) VALUES(_uid, _note);
 IF NOT _block THEN RETURN; END IF;
 INSERT INTO public.mob_confirmation_state(user_id) VALUES(_uid) ON CONFLICT DO NOTHING;
 UPDATE public.mob_confirmation_state SET wins=greatest(wins,50), fails=0, retry_at=NULL WHERE user_id=_uid;
 PERFORM public.rotate_mob_confirmation(_uid);
 UPDATE public.profiles SET mob_confirmation_due=true WHERE id=_uid;
END $$;
REVOKE ALL ON FUNCTION public.bot_flag(uuid,text,boolean) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.answer_mob_confirmation(_challenge uuid, _choice integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.mob_confirmation_state;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Hesaba daxil olun.'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 SELECT * INTO s FROM public.mob_confirmation_state WHERE user_id=auth.uid() FOR UPDATE;
 IF NOT FOUND OR s.wins<50 THEN RETURN jsonb_build_object('required',false); END IF;
 IF s.retry_at>clock_timestamp() OR _challenge IS DISTINCT FROM s.challenge_id THEN RETURN public.read_mob_confirmation(); END IF;
 IF _choice=s.target THEN
  UPDATE public.mob_confirmation_state SET wins=0,fails=0,challenge_id=NULL,target=NULL,choices=NULL,retry_at=NULL WHERE user_id=auth.uid();
  UPDATE public.profiles SET mob_confirmation_due=false WHERE id=auth.uid();
  RETURN jsonb_build_object('required',false);
 END IF;
 PERFORM public.rotate_mob_confirmation(auth.uid());
 IF s.fails >= 2 THEN
  UPDATE public.mob_confirmation_state SET fails=0, retry_at=clock_timestamp()+interval '10 minutes' WHERE user_id=auth.uid();
  INSERT INTO public.bot_suspicions(user_id, note) VALUES(auth.uid(), 'Rəqəm təsdiqi: ardıcıl 3 səhv cavab, 10 dəqiqə gözləmə');
 ELSE
  UPDATE public.mob_confirmation_state SET fails=fails+1, retry_at=clock_timestamp()+interval '2 seconds' WHERE user_id=auth.uid();
 END IF;
 RETURN public.read_mob_confirmation() || jsonb_build_object('wrong',true);
END $$;

-- Server-side rhythm check: timing is measured here, so no browser value can fake it.
CREATE FUNCTION public.bot_tick(_uid uuid, _kind text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE prev timestamptz; g integer[]; gap integer; n integer; med numeric; mad numeric; t timestamptz := clock_timestamp();
BEGIN
 IF _uid IS NULL OR auth.uid() IS DISTINCT FROM _uid THEN RETURN; END IF;
 IF _kind <> 'mob' AND EXISTS(SELECT 1 FROM public.mob_confirmation_state WHERE user_id=_uid AND wins>=50) THEN
  RAISE EXCEPTION 'Davam etmək üçün rəqəm təsdiqini tamamlayın.';
 END IF;
 INSERT INTO public.bot_activity(user_id,kind,last_at) VALUES(_uid,_kind,t) ON CONFLICT (user_id,kind) DO NOTHING;
 IF FOUND THEN RETURN; END IF;
 SELECT last_at, gaps INTO prev, g FROM public.bot_activity WHERE user_id=_uid AND kind=_kind FOR UPDATE;
 gap := least(600000, greatest(0, round(extract(epoch FROM t-prev)*1000)))::integer;
 -- A pause over four seconds starts a new series; shorter gaps are one continuous run.
 IF gap > 4000 THEN g := '{}'; ELSE g := g || gap; END IF;
 n := coalesce(array_length(g,1),0);
 IF n >= 30 THEN
  SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY x) INTO med FROM unnest(g) x;
  SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY abs(x-med)) INTO mad FROM unnest(g) x;
  IF med >= 150 AND mad/med < 0.025 THEN
   PERFORM public.bot_flag(_uid, format('%s: 30 ardıcıl hərəkət eyni ritmlə (orta %s ms, kənarlaşma %s ms)',
    CASE _kind WHEN 'mob' THEN 'Mob döyüşü' WHEN 'dragon' THEN 'Draqon' ELSE 'Oyunçu döyüşü' END, round(med), round(mad)), true);
   g := '{}';
  ELSE
   g := g[n-19:n];
  END IF;
 END IF;
 UPDATE public.bot_activity SET last_at=t, gaps=g WHERE user_id=_uid AND kind=_kind;
END $$;
REVOKE ALL ON FUNCTION public.bot_tick(uuid,text) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.bot_tick_mob() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN PERFORM public.bot_tick(NEW.user_id,'mob'); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.bot_tick_mob() FROM PUBLIC, anon, authenticated;
-- Named to run after guard_mob_confirmation, which takes the profile lock first.
CREATE TRIGGER h_bot_tick BEFORE UPDATE OF round, status ON public.mob_battles FOR EACH ROW
 WHEN (OLD.status='active' AND (NEW.round IS DISTINCT FROM OLD.round OR NEW.status IS DISTINCT FROM OLD.status))
 EXECUTE FUNCTION public.bot_tick_mob();

CREATE FUNCTION public.bot_tick_dragon() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE secs numeric;
BEGIN
 PERFORM public.bot_tick(NEW.user_id,'dragon');
 IF auth.uid() = NEW.user_id AND NEW.version % 200 = 0 AND NEW.hp >= 2000 THEN
  secs := extract(epoch FROM clock_timestamp()-NEW.joined_at);
  IF secs < NEW.version THEN
   PERFORM public.bot_flag(NEW.user_id, format('Draqon: %s atış, 0 səhv, orta %s san', NEW.version, round(secs/NEW.version,2)), false);
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.bot_tick_dragon() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER bot_tick_dragon BEFORE UPDATE OF version ON public.dragon_members FOR EACH ROW
 WHEN (NEW.version > OLD.version) EXECUTE FUNCTION public.bot_tick_dragon();

CREATE FUNCTION public.bot_tick_pvp() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN PERFORM public.bot_tick(NEW.user_id,'pvp'); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.bot_tick_pvp() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER bot_tick_pvp BEFORE UPDATE OF attack ON public.pvp_members FOR EACH ROW
 WHEN (NEW.attack IS NOT NULL AND NEW.attack IS DISTINCT FROM OLD.attack) EXECUTE FUNCTION public.bot_tick_pvp();

-- A click made by code instead of a finger or mouse; noted for the admin at most once an hour.
CREATE FUNCTION public.report_script_click() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NULL THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM public.bot_suspicions WHERE user_id=auth.uid() AND note LIKE 'Skript kliki%' AND created_at > now()-interval '1 hour') THEN RETURN; END IF;
 INSERT INTO public.bot_suspicions(user_id, note) VALUES(auth.uid(), 'Skript kliki: düymə barmaq və ya siçanla deyil, proqramla basılıb (brauzer əlavəsi də ola bilər)');
END $$;
REVOKE ALL ON FUNCTION public.report_script_click() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_script_click() TO authenticated;