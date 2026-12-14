-- Restore the original written Dragon instruction and caller-readable direction.
GRANT SELECT ON public.dragon_members TO authenticated;

CREATE OR REPLACE FUNCTION public.dragon_read(_group uuid DEFAULT NULL::uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE uid uuid:=auth.uid(); rid uuid; result jsonb;
BEGIN PERFORM public.assert_game_access();
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF EXISTS(SELECT 1 FROM dragon_members m JOIN dragon_groups d ON d.id=m.group_id WHERE m.user_id=uid AND m.active AND d.status='active' AND NOT dragon_fight_open(d.created_at,d.hp,clock_timestamp())) THEN
  PERFORM dragon_expire_caller();
 END IF;
 rid:=_group; IF rid IS NULL THEN SELECT group_id INTO rid FROM dragon_members WHERE user_id=uid ORDER BY active DESC,joined_at DESC LIMIT 1; END IF;
 SELECT jsonb_build_object('groups',coalesce((SELECT jsonb_agg(to_jsonb(g)) FROM (SELECT d.*, (SELECT count(*) FROM dragon_members WHERE group_id=d.id AND active) AS count FROM dragon_groups d WHERE (status='active' AND dragon_fight_open(d.created_at,d.hp,clock_timestamp())) OR id=rid ORDER BY created_at DESC LIMIT 100) g),'[]'::jsonb),'own', (SELECT to_jsonb(m) FROM dragon_members m WHERE group_id=rid AND user_id=uid),'group',(SELECT to_jsonb(g) FROM dragon_groups g WHERE id=rid),'members',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'login',p.login,'level',p.level,'side',p.side,'hp',m.hp,'damage',m.damage,'active',m.active) ORDER BY (m.user_id=(SELECT leader_id FROM dragon_groups WHERE id=rid)),m.joined_at,m.user_id) FROM dragon_members m JOIN profiles p ON p.id=m.user_id WHERE m.group_id=rid),'[]'::jsonb),'chat',CASE WHEN EXISTS(SELECT 1 FROM dragon_members WHERE group_id=rid AND user_id=uid AND active) THEN coalesce((SELECT jsonb_agg(to_jsonb(c)) FROM (SELECT c.id,c.body,c.created_at,p.id AS user_id,p.login,p.level,p.side FROM dragon_chat c JOIN profiles p ON p.id=c.user_id WHERE c.group_id=rid ORDER BY c.created_at DESC LIMIT 5) c),'[]'::jsonb) ELSE '[]'::jsonb END,'rewards',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT box,reward_name,created_at FROM dragon_rewards WHERE user_id=uid AND group_id=rid ORDER BY created_at DESC LIMIT 30) r),'[]'::jsonb)) INTO result;
 RETURN result || jsonb_build_object('is_open',dragon_entry_open(clock_timestamp()));
END $function$;

CREATE OR REPLACE FUNCTION public.dragon_shot_snapshot(_group uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE uid uuid:=auth.uid(); result jsonb;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF NOT EXISTS(SELECT 1 FROM dragon_members WHERE group_id=_group AND user_id=uid) THEN RAISE EXCEPTION 'Qrup üzvü deyilsiniz'; END IF;
 SELECT jsonb_build_object('group',to_jsonb(g),'own',(SELECT to_jsonb(m) FROM dragon_members m WHERE m.group_id=g.id AND m.user_id=uid),'members',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'login',p.login,'level',p.level,'side',p.side,'hp',m.hp,'damage',m.damage,'active',m.active) ORDER BY (m.user_id=g.leader_id),m.joined_at,m.user_id) FROM dragon_members m JOIN profiles p ON p.id=m.user_id WHERE m.group_id=g.id),'[]'::jsonb)) INTO result FROM dragon_groups g WHERE g.id=_group;
 RETURN result;
END $function$;

COMMENT ON FUNCTION public.dragon_direction_svg(integer) IS 'DEPRECATED: unused after restoring written Dragon directions in 0210.';
COMMENT ON FUNCTION public.dragon_own_json(public.dragon_members) IS 'DEPRECATED: unused after restoring written Dragon directions in 0210.';