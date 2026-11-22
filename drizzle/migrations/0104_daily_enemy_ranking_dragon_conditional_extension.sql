CREATE OR REPLACE FUNCTION public.dragon_entry_open(_at timestamptz) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT (_at AT TIME ZONE 'Asia/Baku')::time >= time '21:00' AND (_at AT TIME ZONE 'Asia/Baku')::time < time '22:00' $$;
CREATE OR REPLACE FUNCTION public.dragon_fight_open(_created timestamptz, _hp integer, _at timestamptz) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT _hp>0 AND (_created AT TIME ZONE 'Asia/Baku')::date=(_at AT TIME ZONE 'Asia/Baku')::date AND public.dragon_entry_open(_created) AND (public.dragon_entry_open(_at) OR ((_at AT TIME ZONE 'Asia/Baku')::time >= time '22:00' AND (_at AT TIME ZONE 'Asia/Baku')::time < time '23:00' AND _hp < 150000)) $$;
DO $$ DECLARE original text; modified text; BEGIN
SELECT pg_get_functiondef('public.player_leaderboard(text)'::regprocedure) INTO original;
modified:=replace(original, 'm.user_id=p.id AND b.status=''finished'' AND b.winner=m.team', 'm.user_id=p.id AND b.status=''finished'' AND b.completed_at>=day_start AND b.completed_at<day_start+interval ''1 day'' AND b.winner=m.team');
IF modified=original THEN RAISE EXCEPTION 'Expected enemy leaderboard clause not found'; END IF;
EXECUTE modified;
SELECT pg_get_functiondef('public.dragon_action(text,uuid,text,integer,integer,text,uuid,integer)'::regprocedure) INTO original;
EXECUTE replace(original,'21:00–23:00','21:00–22:00');
END $$;
REVOKE ALL ON FUNCTION public.dragon_entry_open(timestamptz),public.dragon_fight_open(timestamptz,integer,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.dragon_entry_open(timestamptz),public.dragon_fight_open(timestamptz,integer,timestamptz) TO authenticated,service_role;