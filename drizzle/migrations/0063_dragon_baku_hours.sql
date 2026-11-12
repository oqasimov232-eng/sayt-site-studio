CREATE OR REPLACE FUNCTION public.dragon_entry_open(_at timestamptz) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT (_at AT TIME ZONE 'Asia/Baku')::time >= time '21:00' AND (_at AT TIME ZONE 'Asia/Baku')::time < time '22:00' $$;
CREATE OR REPLACE FUNCTION public.dragon_fight_open(_created timestamptz, _hp integer, _at timestamptz) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT _hp>0 AND (_created AT TIME ZONE 'Asia/Baku')::date=(_at AT TIME ZONE 'Asia/Baku')::date AND public.dragon_entry_open(_created) AND (public.dragon_entry_open(_at) OR ((_at AT TIME ZONE 'Asia/Baku')::time >= time '22:00' AND (_at AT TIME ZONE 'Asia/Baku')::time < time '23:00' AND _hp<150000)) $$;
REVOKE ALL ON FUNCTION public.dragon_entry_open(timestamptz), public.dragon_fight_open(timestamptz,integer,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.dragon_entry_open(timestamptz), public.dragon_fight_open(timestamptz,integer,timestamptz) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.dragon_expire_caller() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE g dragon_groups; uid uuid:=auth.uid(); BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 PERFORM 1 FROM profiles WHERE id=uid FOR UPDATE;
 FOR g IN SELECT d.* FROM dragon_groups d JOIN dragon_members m ON m.group_id=d.id WHERE m.user_id=uid AND m.active AND d.status='active' ORDER BY d.id FOR UPDATE OF d LOOP
  IF NOT dragon_fight_open(g.created_at,g.hp,clock_timestamp()) THEN
   UPDATE dragon_groups SET status='closed' WHERE id=g.id;
   UPDATE dragon_members SET active=false WHERE group_id=g.id;
  END IF;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.dragon_expire_caller() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.dragon_expire_caller() TO authenticated,service_role;
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.dragon_action(text,uuid,text,integer,integer,text,uuid,integer)'::regprocedure) INTO def;
 IF position('SELECT level INTO lvl FROM profiles WHERE id=uid FOR UPDATE;' in def)=0 THEN RAISE EXCEPTION 'Action insertion point missing'; END IF;
 def:=replace(def,'SELECT level INTO lvl FROM profiles WHERE id=uid FOR UPDATE;','SELECT level INTO lvl FROM profiles WHERE id=uid FOR UPDATE;
 PERFORM dragon_expire_caller();
 IF _action IN (''create'',''join'',''invite'') AND NOT dragon_entry_open(clock_timestamp()) THEN RAISE EXCEPTION ''Qala Bakı vaxtı ilə yalnız 21:00–22:00 açıqdır''; END IF;');
 def:=replace(def,'IF g.id IS NULL THEN RAISE EXCEPTION ''Qrup tapılmadı''; END IF;','IF g.id IS NULL THEN RAISE EXCEPTION ''Qrup tapılmadı''; END IF;
 IF _action IN (''join'',''shoot'',''chat'',''invite'') AND NOT dragon_fight_open(g.created_at,g.hp,clock_timestamp()) THEN RETURN jsonb_build_object(''message'',''Qalanın döyüş vaxtı bitib.''); END IF;');
 EXECUTE def;
 SELECT pg_get_functiondef('public.dragon_read(uuid)'::regprocedure) INTO def;
 IF position('rid:=_group;' in def)=0 THEN RAISE EXCEPTION 'Read insertion point missing'; END IF;
 def:=replace(def,'rid:=_group;','PERFORM dragon_expire_caller();
 rid:=_group;');
 def:=replace(def,'RETURN result;','RETURN result || jsonb_build_object(''is_open'',dragon_entry_open(clock_timestamp()));');
 EXECUTE def;
END $$;