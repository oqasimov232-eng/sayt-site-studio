ALTER TABLE public.pvp_members ADD COLUMN IF NOT EXISTS timed_out_at timestamptz;
COMMENT ON COLUMN public.pvp_members.timed_out_at IS 'Server-recorded missed turn deadline; return protection ends only after genuine player activity.';
CREATE INDEX IF NOT EXISTS pvp_members_pending_return_idx ON public.pvp_members(user_id,timed_out_at DESC) WHERE timed_out_at IS NOT NULL;
UPDATE public.pvp_members m SET timed_out_at=b.completed_at FROM public.pvp_battles b, public.profiles p WHERE m.battle_id=b.id AND m.user_id=p.id AND m.timed_out_at IS NULL AND b.status='finished' AND b.completed_at IS NOT NULL AND EXISTS(SELECT 1 FROM jsonb_array_elements(b.log) r WHERE (r->'lines') @> jsonb_build_array(p.login||' vaxtında zərbə seçmədi.'));
CREATE OR REPLACE FUNCTION public.pvp_pending_return(_uid uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $fn$
 SELECT jsonb_build_object('id',b.id,'finished',true,'is_duel',b.is_duel,'is_group',b.is_group,'player',jsonb_build_object('id',p.id,'login',p.login,'side',p.side,'level',p.level),'opponents',coalesce((SELECT jsonb_agg(jsonb_build_object('id',q.id,'login',q.login,'side',q.side,'level',q.level) ORDER BY q.id) FROM public.pvp_members other JOIN public.profiles q ON q.id=other.user_id WHERE other.battle_id=b.id AND other.team<>m.team),'[]'::jsonb))
 FROM public.pvp_members m JOIN public.pvp_battles b ON b.id=m.battle_id JOIN public.profiles p ON p.id=m.user_id LEFT JOIN public.player_presence pp ON pp.user_id=m.user_id
 WHERE m.user_id=_uid AND m.timed_out_at IS NOT NULL AND b.status='finished' AND (pp.last_seen IS NULL OR pp.last_seen<=m.timed_out_at)
 ORDER BY m.timed_out_at DESC LIMIT 1
$fn$;
REVOKE ALL ON FUNCTION public.pvp_pending_return(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pvp_pending_return(uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.pvp_absent_attacker(_uid uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $fn$
 SELECT coalesce(public.pvp_pending_return(_uid)->'opponents'->0,(SELECT jsonb_build_object('id',pr.id,'login',pr.login,'level',pr.level,'side',pr.side) FROM public.pvp_battles b JOIN public.profiles pr ON pr.id=b.attacker_id LEFT JOIN public.player_presence pp ON pp.user_id=_uid WHERE b.defender_id=_uid AND b.status<>'active' AND (pp.last_seen IS NULL OR pp.last_seen<=b.created_at) ORDER BY b.created_at DESC LIMIT 1))
$fn$;
DO $patch$
DECLARE d text; old text;
BEGIN
 d:=pg_get_functiondef('public.pvp_resolve(uuid)'::regprocedure);
 old:='SET dead_hp=hp,hp=0 WHERE battle_id=_battle AND user_id=a.user_id';
 IF position(old in d)=0 THEN RAISE EXCEPTION 'Timeout patch anchor missing'; END IF;
 EXECUTE replace(d,old,'SET dead_hp=hp,hp=0,timed_out_at=b.deadline WHERE battle_id=_battle AND user_id=a.user_id');
 d:=pg_get_functiondef('public.pvp_action(text,uuid,uuid,uuid,integer,integer,integer)'::regprocedure);
 old:=$q$IF EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=b.id AND team=m.team AND fighting AND attack IS NOT NULL) THEN RAISE EXCEPTION 'Zərbə seçilib. Raundun bitməsini gözləyin'; END IF;$q$;
 IF position(old in d)=0 THEN RAISE EXCEPTION 'Go patch anchor missing'; END IF;
 EXECUTE replace(d,old,'');
 d:=pg_get_functiondef('public.duel_action(text,uuid,uuid)'::regprocedure);
 old:=$q$IF q.id IS NULL THEN RAISE EXCEPTION 'Rəqib tapılmadı'; END IF;$q$;
 IF position(old in d)=0 THEN RAISE EXCEPTION 'Duel patch anchor missing'; END IF;
 EXECUTE replace(d,old,old||$q$
 IF public.pvp_absent_attacker(q.id) IS NOT NULL THEN RAISE EXCEPTION 'Oyunçu son döyüşdən sonra hələ oyuna qayıtmayıb'; END IF;$q$);
END $patch$;
CREATE OR REPLACE FUNCTION public.shield_status(_target uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE u timestamptz; mob jsonb; duel jsonb; bid uuid;
BEGIN
 PERFORM public.assert_game_access();
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 SELECT shield_until INTO u FROM public.profiles WHERE id=_target;
 SELECT jsonb_build_object('id',mb.id,'name',gm.name,'level',gm.level,'hp',mb.mob_hp,'max_hp',mb.mob_max) INTO mob FROM public.mob_battles mb JOIN public.game_mobs gm ON gm.id=mb.mob_id WHERE mb.user_id=_target AND mb.status='active' ORDER BY mb.created_at DESC LIMIT 1;
 bid:=public.pvp_current(_target);
 IF bid IS NOT NULL THEN
 SELECT jsonb_build_object('id',b.id,'is_duel',b.is_duel,'is_group',b.is_group,'finished',false,'player',jsonb_build_object('id',p.id,'login',p.login,'side',p.side,'level',p.level),'opponents',coalesce((SELECT jsonb_agg(jsonb_build_object('id',q.id,'login',q.login,'level',q.level,'side',q.side) ORDER BY q.id) FROM public.pvp_members other JOIN public.profiles q ON q.id=other.user_id WHERE other.battle_id=bid AND other.team<>own.team AND other.fighting),'[]'::jsonb)) INTO duel FROM public.pvp_battles b JOIN public.pvp_members own ON own.battle_id=b.id AND own.user_id=_target JOIN public.profiles p ON p.id=_target WHERE b.id=bid;
 ELSE duel:=public.pvp_pending_return(_target);
 END IF;
 RETURN jsonb_build_object('until',u,'server_now',now(),'mob',mob,'duel',duel,'online',public.pvp_target_online(_target),'attacked_by',CASE WHEN bid IS NULL AND duel IS NULL THEN public.pvp_absent_attacker(_target) END);
END $fn$;
REVOKE ALL ON FUNCTION public.shield_status(uuid),public.pvp_absent_attacker(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.shield_status(uuid),public.pvp_absent_attacker(uuid) TO authenticated,service_role;