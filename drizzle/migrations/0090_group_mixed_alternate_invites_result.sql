-- Qarışıq qrupda komandalar növbələşir: 1-ci gələn rəqibə, sonra növbə ilə
DO $m$ DECLARE def text; BEGIN
 def:=pg_get_functiondef('public.group_battle_action(text,uuid,text,integer,integer,integer,integer,text,integer,text)'::regprocedure);
 def:=replace(def,$x$ELSIF _team NOT IN(0,1) THEN RAISE EXCEPTION 'Komanda seçin'; END IF;$x$,
  $x$ELSE _team:=CASE WHEN (SELECT count(*) FROM public.group_members WHERE room_id=r.id AND active AND team=0)<=(SELECT count(*) FROM public.group_members WHERE room_id=r.id AND active AND team=1) THEN 0 ELSE 1 END; END IF;$x$);
 IF position('team=0)<=(SELECT' in def)=0 THEN RAISE EXCEPTION 'mixed join patch failed'; END IF;
 EXECUTE def;
END $m$;

-- Otaq məlumatına gözləyən dəvətlər əlavə olunur
DO $m$ DECLARE def text; BEGIN
 def:=pg_get_functiondef('public.group_battle_read(uuid)'::regprocedure);
 def:=replace(def,$x$'fund',(SELECT coalesce(sum(paid),0) FROM public.group_members WHERE room_id=r.id AND active),$x$,
  $x$'fund',(SELECT coalesce(sum(paid),0) FROM public.group_members WHERE room_id=r.id AND active),'pending_invites',(SELECT coalesce(jsonb_agg(i.target_id),'[]') FROM public.group_invites i WHERE i.room_id=r.id AND i.status='pending'),$x$);
 IF position('pending_invites' in def)=0 THEN RAISE EXCEPTION 'read patch failed'; END IF;
 EXECUTE def;
END $m$;

-- Bitmiş qrup döyüşünün nəticəsi 10 dəqiqə ərzində oxunur
DO $m$ DECLARE def text; BEGIN
 def:=pg_get_functiondef('public.pvp_read(uuid)'::regprocedure);
 def:=replace(def,$x$'invitations',invites);$x$,
  $x$'invitations',invites,'last_finished',(SELECT b2.id FROM public.pvp_battles b2 JOIN public.pvp_members m2 ON m2.battle_id=b2.id WHERE m2.user_id=auth.uid() AND b2.is_group AND b2.status='finished' AND b2.deadline>now()-interval '10 minutes' ORDER BY b2.deadline DESC LIMIT 1));$x$);
 IF position('last_finished' in def)=0 THEN RAISE EXCEPTION 'pvp_read patch failed'; END IF;
 EXECUTE def;
END $m$;