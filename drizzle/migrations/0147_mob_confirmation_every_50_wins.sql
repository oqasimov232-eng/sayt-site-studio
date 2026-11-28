ALTER TABLE public.profiles ADD COLUMN mob_confirmation_due boolean NOT NULL DEFAULT false;

CREATE TABLE public.mob_confirmation_state (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 wins integer NOT NULL DEFAULT 0,
 challenge_id uuid,
 target integer,
 choices jsonb,
 retry_at timestamptz
);
GRANT ALL ON public.mob_confirmation_state TO service_role;
ALTER TABLE public.mob_confirmation_state ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.rotate_mob_confirmation(_user uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE options jsonb; answer integer;
BEGIN
 SELECT jsonb_agg(n ORDER BY random()) INTO options FROM (SELECT n FROM generate_series(1,9) n ORDER BY random() LIMIT 4) s;
 answer := (options->>(floor(random()*4)::integer))::integer;
 UPDATE public.mob_confirmation_state SET challenge_id=gen_random_uuid(), target=answer, choices=options WHERE user_id=_user;
END $$;
REVOKE ALL ON FUNCTION public.rotate_mob_confirmation(uuid) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.guard_mob_confirmation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE total integer;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF OLD.status <> 'active' THEN RETURN NEW; END IF;
 END IF;
 -- Same lock order as currency mutations: profile, then private confirmation state.
 PERFORM 1 FROM public.profiles WHERE id=NEW.user_id FOR UPDATE;
 INSERT INTO public.mob_confirmation_state(user_id) VALUES(NEW.user_id) ON CONFLICT DO NOTHING;
 SELECT wins INTO total FROM public.mob_confirmation_state WHERE user_id=NEW.user_id FOR UPDATE;
 IF total >= 50 THEN
  RAISE EXCEPTION 'Döyüşə davam etmək üçün rəqəm təsdiqini tamamlayın.';
 END IF;
 IF TG_OP='UPDATE' AND NEW.status='won' THEN
  UPDATE public.mob_confirmation_state SET wins=wins+1 WHERE user_id=NEW.user_id;
  IF total+1=50 THEN
   PERFORM public.rotate_mob_confirmation(NEW.user_id);
   UPDATE public.profiles SET mob_confirmation_due=true WHERE id=NEW.user_id;
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_mob_confirmation() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_mob_confirmation BEFORE INSERT OR UPDATE OF status, round, player_hp, mob_hp ON public.mob_battles FOR EACH ROW EXECUTE FUNCTION public.guard_mob_confirmation();

CREATE FUNCTION public.read_mob_confirmation() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.mob_confirmation_state;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Hesaba daxil olun.'; END IF;
 SELECT * INTO s FROM public.mob_confirmation_state WHERE user_id=auth.uid();
 IF NOT FOUND OR s.wins<50 THEN RETURN jsonb_build_object('required',false); END IF;
 RETURN jsonb_build_object('required',true,'id',s.challenge_id,'target',s.target,'choices',s.choices,'retry_seconds',greatest(0,ceil(extract(epoch FROM s.retry_at-clock_timestamp()))::integer));
END $$;
REVOKE ALL ON FUNCTION public.read_mob_confirmation() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.read_mob_confirmation() TO authenticated;

CREATE FUNCTION public.answer_mob_confirmation(_challenge uuid, _choice integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.mob_confirmation_state;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Hesaba daxil olun.'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 SELECT * INTO s FROM public.mob_confirmation_state WHERE user_id=auth.uid() FOR UPDATE;
 IF NOT FOUND OR s.wins<50 THEN RETURN jsonb_build_object('required',false); END IF;
 IF s.retry_at>clock_timestamp() OR _challenge IS DISTINCT FROM s.challenge_id THEN RETURN public.read_mob_confirmation(); END IF;
 IF _choice=s.target THEN
  UPDATE public.mob_confirmation_state SET wins=0,challenge_id=NULL,target=NULL,choices=NULL,retry_at=NULL WHERE user_id=auth.uid();
  UPDATE public.profiles SET mob_confirmation_due=false WHERE id=auth.uid();
  RETURN jsonb_build_object('required',false);
 END IF;
 PERFORM public.rotate_mob_confirmation(auth.uid());
 UPDATE public.mob_confirmation_state SET retry_at=clock_timestamp()+interval '2 seconds' WHERE user_id=auth.uid();
 RETURN public.read_mob_confirmation() || jsonb_build_object('wrong',true);
END $$;
REVOKE ALL ON FUNCTION public.answer_mob_confirmation(uuid,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.answer_mob_confirmation(uuid,integer) TO authenticated;