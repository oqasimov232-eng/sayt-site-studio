ALTER TABLE public.pvp_members ADD COLUMN IF NOT EXISTS timed_out_opponent_id uuid REFERENCES public.profiles(id);
COMMENT ON COLUMN public.pvp_members.timed_out_opponent_id IS 'Actual opposing fighter captured atomically when a turn times out.';
DO $patch$
DECLARE d text; old text;
BEGIN
 d:=pg_get_functiondef('public.pvp_resolve(uuid)'::regprocedure);
 old:='SET dead_hp=hp,hp=0,timed_out_at=b.deadline WHERE battle_id=_battle AND user_id=a.user_id';
 IF position(old in d)=0 THEN RAISE EXCEPTION 'Opponent snapshot anchor missing'; END IF;
 EXECUTE replace(d,old,'SET dead_hp=hp,hp=0,timed_out_at=b.deadline,timed_out_opponent_id=(SELECT rival.user_id FROM public.pvp_members rival WHERE rival.battle_id=_battle AND rival.team<>a.team AND rival.fighting ORDER BY rival.user_id LIMIT 1) WHERE battle_id=_battle AND user_id=a.user_id');
END $patch$;
CREATE OR REPLACE FUNCTION public.pvp_pending_return(_uid uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $fn$
 SELECT jsonb_build_object('id',b.id,'finished',true,'is_duel',b.is_duel,'is_group',b.is_group,'player',jsonb_build_object('id',p.id,'login',p.login,'side',p.side,'level',p.level),'opponents',coalesce((SELECT jsonb_agg(jsonb_build_object('id',q.id,'login',q.login,'side',q.side,'level',q.level)) FROM public.profiles q WHERE q.id=coalesce(m.timed_out_opponent_id,(SELECT other.user_id FROM public.pvp_members other WHERE other.battle_id=b.id AND other.team<>m.team ORDER BY CASE WHEN other.user_id IN(b.attacker_id,b.defender_id) THEN 0 ELSE 1 END,other.user_id LIMIT 1))),'[]'::jsonb))
 FROM public.pvp_members m JOIN public.pvp_battles b ON b.id=m.battle_id JOIN public.profiles p ON p.id=m.user_id LEFT JOIN public.player_presence pp ON pp.user_id=m.user_id
 WHERE m.user_id=_uid AND m.timed_out_at IS NOT NULL AND b.status='finished' AND (pp.last_seen IS NULL OR pp.last_seen<=m.timed_out_at)
 ORDER BY m.timed_out_at DESC LIMIT 1
$fn$;
REVOKE ALL ON FUNCTION public.pvp_pending_return(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pvp_pending_return(uuid) TO authenticated,service_role;