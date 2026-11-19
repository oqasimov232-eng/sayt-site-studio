CREATE TABLE public.group_invites(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), room_id uuid NOT NULL REFERENCES public.group_rooms(id),
 sender_id uuid NOT NULL REFERENCES public.profiles(id), target_id uuid NOT NULL REFERENCES public.profiles(id),
 team integer NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'pending', created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.group_invites TO authenticated; GRANT ALL ON public.group_invites TO service_role;
ALTER TABLE public.group_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY group_invites_own ON public.group_invites FOR SELECT TO authenticated USING (auth.uid() IN (sender_id,target_id));
CREATE UNIQUE INDEX group_invites_pending ON public.group_invites(room_id,target_id) WHERE status='pending';
CREATE INDEX group_invites_target ON public.group_invites(target_id) WHERE status='pending';

DO $m$ DECLARE def text; BEGIN
 def:=pg_get_functiondef('public.group_battle_action(text,uuid,text,integer,integer,integer,integer,text,integer,text)'::regprocedure);
 def:=replace(def,$x$INSERT INTO public.system_messages(user_id,body) VALUES(q.id,p.login||' sizi «'||r.name||'» qrup döyüşünə çağırır. Menyu → Qrup Döyüşləri.');$x$,
 $x$INSERT INTO public.group_invites(room_id,sender_id,target_id,team) VALUES(r.id,p.id,q.id,(SELECT team FROM public.group_members WHERE room_id=r.id AND user_id=p.id)) ON CONFLICT (room_id,target_id) WHERE status='pending' DO NOTHING;$x$);
 IF position('group_invites' in def)=0 THEN RAISE EXCEPTION 'invite patch failed'; END IF;
 EXECUTE def;
END $m$;

CREATE OR REPLACE FUNCTION public.group_my_state() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT jsonb_build_object(
  'room',(SELECT m.room_id FROM public.group_members m JOIN public.group_rooms r ON r.id=m.room_id WHERE m.user_id=auth.uid() AND m.active AND r.status='waiting' LIMIT 1),
  'invites',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'login',p.login,'room',r.name) ORDER BY i.created_at),'[]') FROM public.group_invites i JOIN public.group_rooms r ON r.id=i.room_id JOIN public.profiles p ON p.id=i.sender_id
    WHERE i.target_id=auth.uid() AND i.status='pending' AND r.status='waiting' AND r.start_at>now()));
$$;
REVOKE ALL ON FUNCTION public.group_my_state() FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.group_my_state() TO authenticated;

CREATE OR REPLACE FUNCTION public.group_invite_answer(_invite uuid,_accept boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE i group_invites;
BEGIN
 SELECT * INTO i FROM public.group_invites WHERE id=_invite AND target_id=auth.uid() AND status='pending' FOR UPDATE;
 IF i.id IS NULL THEN RAISE EXCEPTION 'Çağırış tapılmadı'; END IF;
 UPDATE public.group_invites SET status=CASE WHEN _accept THEN 'accepted' ELSE 'declined' END WHERE id=i.id;
 IF NOT _accept THEN RETURN jsonb_build_object('room',NULL); END IF;
 RETURN public.group_battle_action('join',i.room_id,NULL,NULL,NULL,NULL,NULL,NULL,i.team,NULL);
END $$;
REVOKE ALL ON FUNCTION public.group_invite_answer(uuid,boolean) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.group_invite_answer(uuid,boolean) TO authenticated;