DO $m$
DECLARE d text; a text := $a$RAISE EXCEPTION 'Oyunçu artıq döyüşdədir'; END IF;$a$; n text;
BEGIN
 SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p WHERE p.proname='pvp_action' AND p.pronamespace='public'::regnamespace;
 IF d IS NULL OR position(a in d)=0 THEN RAISE EXCEPTION 'pvp_action anchor missing'; END IF;
 IF position('Cavab gözləyən duel' in d)>0 THEN RETURN; END IF;
 n := a || E'\n  IF EXISTS(SELECT 1 FROM public.duel_requests WHERE status=''pending'' AND expires_at>now() AND (sender_id IN(p.id,q.id) OR recipient_id IN(p.id,q.id))) THEN RAISE EXCEPTION ''Cavab gözləyən duel təklifi var. Hücum mümkün deyil''; END IF;';
 d := overlay(d placing n from position(a in d) for length(a));
 EXECUTE d;
END $m$;