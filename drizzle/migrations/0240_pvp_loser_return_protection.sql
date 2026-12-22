CREATE INDEX IF NOT EXISTS pvp_members_user_idx ON public.pvp_members(user_id);

CREATE OR REPLACE FUNCTION public.pvp_absent_attacker(_uid uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT coalesce(
  public.pvp_pending_return(_uid)->'opponents'->0,
  (SELECT jsonb_build_object('id',pr.id,'login',pr.login,'level',pr.level,'side',pr.side) FROM public.pvp_battles b JOIN public.profiles pr ON pr.id=b.attacker_id LEFT JOIN public.player_presence pp ON pp.user_id=_uid WHERE b.defender_id=_uid AND b.status<>'active' AND (pp.last_seen IS NULL OR pp.last_seen<=b.created_at) ORDER BY b.created_at DESC LIMIT 1),
  -- Uduzan oyunçu döyüş bitəndən sonra hələ klik etməyibsə qorunur
  (SELECT jsonb_build_object('id',pr.id,'login',pr.login,'level',pr.level,'side',pr.side)
   FROM public.pvp_members m
   JOIN public.pvp_battles b ON b.id=m.battle_id
   LEFT JOIN public.player_presence pp ON pp.user_id=_uid
   JOIN LATERAL (SELECT other.user_id FROM public.pvp_members other WHERE other.battle_id=b.id AND other.team<>m.team ORDER BY CASE WHEN other.user_id IN(b.attacker_id,b.defender_id) THEN 0 ELSE 1 END,other.user_id LIMIT 1) o ON true
   JOIN public.profiles pr ON pr.id=o.user_id
   WHERE m.user_id=_uid AND b.status='finished' AND b.completed_at IS NOT NULL
     AND (m.hp<=0 OR b.winner IS DISTINCT FROM m.team)
     AND (pp.last_seen IS NULL OR pp.last_seen<=b.completed_at)
   ORDER BY b.completed_at DESC LIMIT 1))
$function$;