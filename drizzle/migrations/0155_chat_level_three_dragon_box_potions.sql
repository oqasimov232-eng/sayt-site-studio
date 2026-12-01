SET LOCAL lock_timeout='1500ms';
CREATE OR REPLACE FUNCTION public.guard_message_level() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE sender uuid; lvl integer;
BEGIN
 sender:=CASE WHEN TG_TABLE_NAME='player_mail' THEN (to_jsonb(NEW)->>'sender_id')::uuid ELSE (to_jsonb(NEW)->>'user_id')::uuid END;
 IF public.has_role(sender,'admin') THEN RETURN NEW; END IF;
 SELECT level INTO lvl FROM public.profiles WHERE id=sender;
 IF coalesce(lvl,0)>=3 THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='player_mail' AND public.has_role((to_jsonb(NEW)->>'recipient_id')::uuid,'admin') THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='player_mail' AND pg_trigger_depth()>1 THEN RETURN NULL; END IF;
 RAISE EXCEPTION 'Mesaj yazmaq üçün ən azı 3-cü səviyyə tələb olunur. Aşağı səviyyədə yalnız administratora şəxsi mesaj yaza bilərsiniz.';
END $$;
REVOKE ALL ON FUNCTION public.guard_message_level() FROM PUBLIC,anon,authenticated;
DO $dragon$ DECLARE def text; anchor text:='(_box=3 AND kind=''potion'' AND boost_pct=30) OR (_box IN(4,5) AND kind=''potion'' AND boost_pct=40) OR (_box=5 AND kind=''stone'' AND boost_pct=10 AND (name ILIKE ''%qara%'' OR name ILIKE ''%yaşıl%''))'; BEGIN
 SELECT pg_get_functiondef('public.dragon_action(text,uuid,text,integer,integer,text,uuid,integer)'::regprocedure) INTO def;
 IF position(anchor in def)=0 THEN RAISE EXCEPTION 'Dragon box anchor missing'; END IF;
 def:=replace(def,anchor,'_box=5 AND ((kind=''potion'' AND boost_pct=40 AND potion_stat<>''heal'') OR (kind=''stone'' AND boost_pct=10 AND (name ILIKE ''%qara%'' OR name ILIKE ''%yaşıl%'')))');
 EXECUTE def;
END $dragon$;