-- A scripted click now raises the digit check at once; a pending check or lockout is left untouched so the call cannot clear it.
CREATE OR REPLACE FUNCTION public.report_script_click() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid();
BEGIN
 IF uid IS NULL THEN RETURN; END IF;
 PERFORM 1 FROM public.profiles WHERE id=uid FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM public.bot_suspicions WHERE user_id=uid AND note LIKE 'Skript kliki%' AND created_at > now()-interval '1 hour') THEN
  INSERT INTO public.bot_suspicions(user_id, note) VALUES(uid, 'Skript kliki: düymə barmaq və ya siçanla deyil, proqramla basılıb (brauzer əlavəsi də ola bilər)');
 END IF;
 INSERT INTO public.mob_confirmation_state(user_id) VALUES(uid) ON CONFLICT DO NOTHING;
 PERFORM 1 FROM public.mob_confirmation_state WHERE user_id=uid AND wins>=50 FOR UPDATE;
 IF FOUND THEN RETURN; END IF;
 UPDATE public.mob_confirmation_state SET wins=50, fails=0, retry_at=NULL WHERE user_id=uid;
 PERFORM public.rotate_mob_confirmation(uid);
 UPDATE public.profiles SET mob_confirmation_due=true WHERE id=uid;
END $$;
REVOKE ALL ON FUNCTION public.report_script_click() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_script_click() TO authenticated;

-- An account flagged in the last 24 hours meets the next check after 15 wins instead of 50.
CREATE OR REPLACE FUNCTION public.answer_mob_confirmation(_challenge uuid, _choice integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.mob_confirmation_state; start_wins integer := 0;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Hesaba daxil olun.'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 SELECT * INTO s FROM public.mob_confirmation_state WHERE user_id=auth.uid() FOR UPDATE;
 IF NOT FOUND OR s.wins<50 THEN RETURN jsonb_build_object('required',false); END IF;
 IF s.retry_at>clock_timestamp() OR _challenge IS DISTINCT FROM s.challenge_id THEN RETURN public.read_mob_confirmation(); END IF;
 IF _choice=s.target THEN
  IF EXISTS(SELECT 1 FROM public.bot_suspicions WHERE user_id=auth.uid() AND created_at > now()-interval '24 hours'
    AND (note LIKE 'Skript kliki%' OR note LIKE 'Rəqəm təsdiqi%' OR note LIKE '%eyni ritmlə%')) THEN start_wins := 35; END IF;
  UPDATE public.mob_confirmation_state SET wins=start_wins,fails=0,challenge_id=NULL,target=NULL,choices=NULL,retry_at=NULL WHERE user_id=auth.uid();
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