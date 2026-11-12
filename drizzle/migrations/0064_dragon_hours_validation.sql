DO $$ BEGIN
 IF dragon_entry_open('2026-11-12 16:59:59+00') OR NOT dragon_entry_open('2026-11-12 17:00:00+00') OR dragon_entry_open('2026-11-12 18:00:00+00') THEN RAISE EXCEPTION 'Entry hour boundary failed'; END IF;
 IF NOT dragon_fight_open('2026-11-12 17:00:00+00',149999,'2026-11-12 18:00:00+00') OR dragon_fight_open('2026-11-12 17:00:00+00',150000,'2026-11-12 18:00:00+00') THEN RAISE EXCEPTION 'Strict 30 percent boundary failed'; END IF;
 IF NOT dragon_fight_open('2026-11-12 17:00:00+00',1,'2026-11-12 18:59:59+00') OR dragon_fight_open('2026-11-12 17:00:00+00',1,'2026-11-12 19:00:00+00') OR dragon_fight_open('2026-11-12 17:00:00+00',1,'2026-11-13 17:00:00+00') THEN RAISE EXCEPTION 'Extension deadline failed'; END IF;
END $$;
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.dragon_read(uuid)'::regprocedure) INTO def;
 IF position('WHERE status=''active'' OR id=rid' in def)=0 THEN RAISE EXCEPTION 'Group filter insertion point missing'; END IF;
 def:=replace(def,'WHERE status=''active'' OR id=rid','WHERE (status=''active'' AND dragon_fight_open(d.created_at,d.hp,clock_timestamp())) OR id=rid');
 EXECUTE def;
END $$;