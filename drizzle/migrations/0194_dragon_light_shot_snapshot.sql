CREATE OR REPLACE FUNCTION public.dragon_shot_snapshot(_group uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); result jsonb;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF NOT EXISTS(SELECT 1 FROM dragon_members WHERE group_id=_group AND user_id=uid) THEN RAISE EXCEPTION 'Qrup üzvü deyilsiniz'; END IF;
 SELECT jsonb_build_object('group',to_jsonb(g),'own',(SELECT to_jsonb(m) FROM dragon_members m WHERE m.group_id=g.id AND m.user_id=uid),'members',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'login',p.login,'level',p.level,'side',p.side,'hp',m.hp,'damage',m.damage,'active',m.active) ORDER BY (m.user_id=g.leader_id),m.joined_at,m.user_id) FROM dragon_members m JOIN profiles p ON p.id=m.user_id WHERE m.group_id=g.id),'[]'::jsonb)) INTO result FROM dragon_groups g WHERE g.id=_group;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.dragon_shot_snapshot(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dragon_shot_snapshot(uuid) TO service_role;
DO $patch$
DECLARE def text; a integer; b integer; shoot text; fixed text;
BEGIN
 SELECT pg_get_functiondef('public.dragon_action(text,uuid,text,integer,integer,text,uuid,integer)'::regprocedure) INTO def;
 a:=position('IF _action=''shoot'' THEN' || chr(10) IN def);
 b:=position('SELECT * INTO m FROM dragon_members WHERE group_id=g.id AND user_id=uid FOR UPDATE;' IN def);
 IF a=0 OR b<=a THEN RAISE EXCEPTION 'Dragon shoot block not found'; END IF;
 shoot:=substr(def,a,b-a);
 fixed:=replace(shoot,'RETURN ''{}''::jsonb;','RETURN jsonb_build_object(''shot'',public.dragon_shot_snapshot(g.id));');
 fixed:=replace(fixed,'RETURN jsonb_build_object(''message'',''Qələbə! Əjdaha məğlub edildi.'');','RETURN jsonb_build_object(''message'',''Qələbə! Əjdaha məğlub edildi.'',''shot'',public.dragon_shot_snapshot(g.id));');
 fixed:=replace(fixed,'ELSE ''Səhv mövqe: 200 can itirdiniz.'' END);','ELSE ''Səhv mövqe: 200 can itirdiniz.'' END,''shot'',public.dragon_shot_snapshot(g.id));');
 IF fixed=shoot OR position('dragon_read' IN fixed)>0 THEN RAISE EXCEPTION 'Dragon shot patch failed'; END IF;
 EXECUTE substr(def,1,a-1)||fixed||substr(def,b);
 SELECT pg_get_functiondef('public.dragon_read(uuid)'::regprocedure) INTO def;
 fixed:=replace(def,'''active'',m.active)) FROM dragon_members m JOIN profiles p','''active'',m.active) ORDER BY (m.user_id=(SELECT leader_id FROM dragon_groups WHERE id=rid)),m.joined_at,m.user_id) FROM dragon_members m JOIN profiles p');
 IF fixed=def THEN RAISE EXCEPTION 'Dragon member order patch failed'; END IF;
 EXECUTE fixed;
END $patch$;