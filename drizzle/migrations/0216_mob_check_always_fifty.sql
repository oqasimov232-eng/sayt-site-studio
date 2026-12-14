-- A correct answer restarts the count at zero for every account; the 15-win repeat rule is withdrawn.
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
-- Accounts already restarted at 35 under the withdrawn rule get the full 50 again.
UPDATE public.mob_confirmation_state SET wins=GREATEST(wins-35,0) WHERE wins BETWEEN 35 AND 49
 AND user_id IN (SELECT user_id FROM public.bot_suspicions WHERE created_at > now()-interval '24 hours');