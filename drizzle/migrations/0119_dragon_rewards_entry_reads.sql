DO $$ DECLARE def text; old text:='jsonb_build_object(''pending_rewards'', public.dragon_pending_rewards())'; BEGIN
 SELECT pg_get_functiondef('public.dragon_read(uuid)'::regprocedure) INTO def;
 IF position(old in def)=0 THEN RAISE EXCEPTION 'Pending rewards anchor missing'; END IF;
 def:=replace(def,old,'jsonb_build_object(''pending_rewards'', CASE WHEN _group IS NULL THEN public.dragon_pending_rewards() ELSE ''[]''::jsonb END)');
 EXECUTE def;
 SELECT pg_get_functiondef('public.item_transfer_action(text,uuid,uuid,uuid,integer,boolean)'::regprocedure) INTO def;
 def:=replace(def,'SELECT * INTO pr FROM public.profiles WHERE id=me FOR UPDATE;','SELECT * INTO pr FROM public.profiles WHERE id=me FOR UPDATE; IF EXISTS(SELECT 1 FROM public.item_transfers WHERE sender_id=me AND status=''pending'') THEN RAISE EXCEPTION ''Əvvəlki göndərişin cavabını gözləyin''; END IF;');
 EXECUTE def;
END $$;