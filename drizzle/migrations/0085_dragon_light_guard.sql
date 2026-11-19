CREATE OR REPLACE FUNCTION public.dragon_my_active_group() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT m.group_id FROM dragon_members m JOIN dragon_groups d ON d.id=m.group_id
 WHERE m.user_id=auth.uid() AND m.active AND d.status='active' AND dragon_fight_open(d.created_at,d.hp,clock_timestamp()) LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.dragon_my_active_group() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dragon_my_active_group() TO authenticated;

CREATE OR REPLACE FUNCTION public.dragon_read(_group uuid DEFAULT NULL::uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE uid uuid:=auth.uid(); rid uuid; result jsonb;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF EXISTS(SELECT 1 FROM dragon_members m JOIN dragon_groups d ON d.id=m.group_id WHERE m.user_id=uid AND m.active AND d.status='active' AND NOT dragon_fight_open(d.created_at,d.hp,clock_timestamp())) THEN
  PERFORM dragon_expire_caller();
 END IF;
 rid:=_group; IF rid IS NULL THEN SELECT group_id INTO rid FROM dragon_members WHERE user_id=uid ORDER BY active DESC,joined_at DESC LIMIT 1; END IF;
 SELECT jsonb_build_object('groups',coalesce((SELECT jsonb_agg(to_jsonb(g)) FROM (SELECT d.*, (SELECT count(*) FROM dragon_members WHERE group_id=d.id AND active) AS count FROM dragon_groups d WHERE (status='active' AND dragon_fight_open(d.created_at,d.hp,clock_timestamp())) OR id=rid ORDER BY created_at DESC LIMIT 100) g),'[]'::jsonb),'own', (SELECT to_jsonb(m) FROM dragon_members m WHERE group_id=rid AND user_id=uid),'group',(SELECT to_jsonb(g) FROM dragon_groups g WHERE id=rid),'members',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'login',p.login,'level',p.level,'side',p.side,'hp',m.hp,'damage',m.damage,'active',m.active)) FROM dragon_members m JOIN profiles p ON p.id=m.user_id WHERE m.group_id=rid),'[]'::jsonb),'chat',CASE WHEN EXISTS(SELECT 1 FROM dragon_members WHERE group_id=rid AND user_id=uid) THEN coalesce((SELECT jsonb_agg(to_jsonb(c)) FROM (SELECT c.id,c.body,c.created_at,p.id AS user_id,p.login,p.level,p.side FROM dragon_chat c JOIN profiles p ON p.id=c.user_id WHERE c.group_id=rid ORDER BY c.created_at DESC LIMIT 50) c),'[]'::jsonb) ELSE '[]'::jsonb END,'rewards',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT box,reward_name,created_at FROM dragon_rewards WHERE user_id=uid AND group_id=rid ORDER BY created_at DESC LIMIT 30) r),'[]'::jsonb)) INTO result;
 RETURN result || jsonb_build_object('is_open',dragon_entry_open(clock_timestamp()));
END $function$;
CREATE INDEX IF NOT EXISTS dragon_members_user ON public.dragon_members(user_id);
CREATE INDEX IF NOT EXISTS dragon_groups_status_created ON public.dragon_groups(status, created_at DESC);