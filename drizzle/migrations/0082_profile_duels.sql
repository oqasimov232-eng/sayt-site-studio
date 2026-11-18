ALTER TABLE public.pvp_battles ADD COLUMN is_duel boolean NOT NULL DEFAULT false;
CREATE TABLE public.duel_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sender_id uuid NOT NULL REFERENCES public.profiles(id), recipient_id uuid NOT NULL REFERENCES public.profiles(id), status text NOT NULL DEFAULT 'pending', created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now()+interval '180 seconds', battle_id uuid REFERENCES public.pvp_battles(id));
GRANT SELECT ON public.duel_requests TO authenticated;
GRANT ALL ON public.duel_requests TO service_role;
ALTER TABLE public.duel_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY duel_participants_read ON public.duel_requests FOR SELECT TO authenticated USING(auth.uid() IN(sender_id,recipient_id));
CREATE INDEX duel_pending_participants ON public.duel_requests(sender_id,recipient_id) WHERE status='pending';
CREATE OR REPLACE FUNCTION public.duel_action(_action text, _target uuid DEFAULT NULL, _request uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.duel_requests; p public.profiles; q public.profiles; result jsonb; bid uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 PERFORM pg_advisory_xact_lock(731126);
 UPDATE public.duel_requests SET status='expired' WHERE status='pending' AND expires_at<=now();
 IF _action='send' THEN
  IF _target IS NULL OR _target=auth.uid() THEN RAISE EXCEPTION 'Yanlış rəqib'; END IF;
  PERFORM 1 FROM public.profiles WHERE id IN(auth.uid(),_target) ORDER BY id FOR UPDATE;
  SELECT * INTO p FROM public.profiles WHERE id=auth.uid(); SELECT * INTO q FROM public.profiles WHERE id=_target;
  IF q.id IS NULL THEN RAISE EXCEPTION 'Rəqib tapılmadı'; END IF;
  IF abs(p.level-q.level)>1 THEN RAISE EXCEPTION 'Duel üçün səviyyə fərqi ən çox 1 olmalıdır'; END IF;
  IF p.side='neytral' OR q.side='neytral' THEN RAISE EXCEPTION 'Neytral mövqedə duel mümkün deyil'; END IF;
  IF NOT public.pvp_target_online(q.id) THEN RAISE EXCEPTION 'Oyunçu oyunda deyil'; END IF;
  IF p.shield_until>now() OR q.shield_until>now() THEN RAISE EXCEPTION 'Qalxan aktivdir'; END IF;
  IF public.pvp_current(p.id) IS NOT NULL OR public.pvp_current(q.id) IS NOT NULL OR EXISTS(SELECT 1 FROM public.mob_battles WHERE user_id IN(p.id,q.id) AND status='active') OR EXISTS(SELECT 1 FROM public.dragon_members WHERE user_id IN(p.id,q.id) AND active) OR EXISTS(SELECT 1 FROM public.zombie_members WHERE user_id IN(p.id,q.id) AND active) THEN RAISE EXCEPTION 'Oyunçu başqa döyüşdədir'; END IF;
  IF EXISTS(SELECT 1 FROM public.duel_requests WHERE status='pending' AND (sender_id IN(p.id,q.id) OR recipient_id IN(p.id,q.id))) THEN RAISE EXCEPTION 'Artıq cavab gözlənilən duel var'; END IF;
  INSERT INTO public.duel_requests(sender_id,recipient_id) VALUES(p.id,q.id) RETURNING * INTO r;
  INSERT INTO public.system_messages(user_id,body) VALUES(q.id,p.login||' sizi duelə çağırır. Təklifi 180 saniyə ərzində qəbul edə bilərsiniz.');
  RETURN jsonb_build_object('battle',NULL,'request',r.id);
 END IF;
 SELECT * INTO r FROM public.duel_requests WHERE id=_request AND auth.uid() IN(sender_id,recipient_id) FOR UPDATE;
 IF r.id IS NULL THEN RAISE EXCEPTION 'Duel tapılmadı'; END IF;
 IF r.status<>'pending' THEN RETURN jsonb_build_object('battle',NULL,'status',r.status); END IF;
 IF _action='cancel' AND r.sender_id=auth.uid() THEN UPDATE public.duel_requests SET status='cancelled' WHERE id=r.id;
 ELSIF _action='decline' AND r.recipient_id=auth.uid() THEN UPDATE public.duel_requests SET status='declined' WHERE id=r.id;
 ELSIF _action='accept' AND r.recipient_id=auth.uid() THEN
  result:=public.pvp_action('start',_target=>r.sender_id); bid:=(result->>'battle')::uuid;
  UPDATE public.pvp_battles SET is_duel=true,deadline=now()+interval '69 seconds' WHERE id=bid;
  UPDATE public.duel_requests SET status='accepted',battle_id=bid WHERE id=r.id;
  UPDATE public.duel_requests SET status='cancelled' WHERE status='pending' AND (sender_id IN(r.sender_id,r.recipient_id) OR recipient_id IN(r.sender_id,r.recipient_id));
  RETURN jsonb_build_object('battle',bid);
 ELSE RAISE EXCEPTION 'Duel əməliyyatına icazə yoxdur'; END IF;
 RETURN jsonb_build_object('battle',NULL);
END $$;
REVOKE ALL ON FUNCTION public.duel_action(text,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.duel_action(text,uuid,uuid) TO authenticated;
DO $patch$
DECLARE old text; updated text;
BEGIN
 old:=pg_get_functiondef('public.pvp_action(text,uuid,uuid,uuid,integer,integer,integer)'::regprocedure);
 updated:=replace(old,'PERFORM public.pvp_resolve(b.id);','IF b.is_duel AND _action IN(''invite'',''accept'',''go'') THEN RAISE EXCEPTION ''Duelə köməkçi qoşula bilməz''; END IF; PERFORM public.pvp_resolve(b.id);');
 IF updated=old THEN RAISE EXCEPTION 'pvp_action patch mismatch'; END IF; EXECUTE updated;
 old:=pg_get_functiondef('public.pvp_resolve(uuid)'::regprocedure);
 updated:=replace(old,'deadline=now()+interval ''120 seconds''','deadline=now()+CASE WHEN b.is_duel THEN interval ''69 seconds'' ELSE interval ''120 seconds'' END');
 IF updated=old THEN RAISE EXCEPTION 'pvp_resolve patch mismatch'; END IF; EXECUTE updated;
 old:=pg_get_functiondef('public.pvp_read(uuid)'::regprocedure);
 updated:=replace(old,'bid:=public.pvp_current(auth.uid());','UPDATE public.duel_requests SET status=''expired'' WHERE status=''pending'' AND expires_at<=now(); bid:=public.pvp_current(auth.uid());');
 updated:=replace(updated,'IF bt.status=''active'' AND own.hp>0 THEN','IF bt.status=''active'' AND own.hp>0 AND NOT bt.is_duel THEN');
 updated:=replace(updated,'''active'',bid,','''active'',bid,''active_is_duel'',coalesce((SELECT is_duel FROM public.pvp_battles WHERE id=bid),false),''duel_requests'',(SELECT coalesce(jsonb_agg(jsonb_build_object(''id'',dr.id,''sender_id'',dr.sender_id,''recipient_id'',dr.recipient_id,''login'',pr.login,''expires_at'',dr.expires_at)),''[]'') FROM public.duel_requests dr JOIN public.profiles pr ON pr.id=CASE WHEN dr.sender_id=auth.uid() THEN dr.recipient_id ELSE dr.sender_id END WHERE auth.uid() IN(dr.sender_id,dr.recipient_id) AND dr.status=''pending'' AND dr.expires_at>now()),');
 IF updated=old THEN RAISE EXCEPTION 'pvp_read patch mismatch'; END IF; EXECUTE updated;
END $patch$;