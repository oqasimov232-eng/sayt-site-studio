CREATE OR REPLACE FUNCTION public.pvp_target_online(_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT EXISTS(SELECT 1 FROM public.player_presence WHERE user_id=_uid AND last_seen>=now()-interval '10 minutes')
$$;
CREATE OR REPLACE FUNCTION public.pvp_absent_attacker(_uid uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT jsonb_build_object('id',pr.id,'login',pr.login,'level',pr.level,'side',pr.side)
 FROM public.pvp_battles b JOIN public.profiles pr ON pr.id=b.attacker_id
 LEFT JOIN public.player_presence pp ON pp.user_id=_uid
 WHERE b.defender_id=_uid AND b.status<>'active' AND (pp.last_seen IS NULL OR pp.last_seen<=b.created_at)
 ORDER BY b.created_at DESC LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.pvp_target_online(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.pvp_absent_attacker(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pvp_target_online(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.pvp_absent_attacker(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.shield_status(_target uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE u timestamptz; mob jsonb; duel jsonb; bid uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 SELECT shield_until INTO u FROM public.profiles WHERE id=_target;
 SELECT jsonb_build_object('id',mb.id,'name',gm.name,'level',gm.level,'hp',mb.mob_hp,'max_hp',mb.mob_max) INTO mob FROM public.mob_battles mb JOIN public.game_mobs gm ON gm.id=mb.mob_id WHERE mb.user_id=_target AND mb.status='active' ORDER BY mb.created_at DESC LIMIT 1;
 bid:=public.pvp_current(_target);
 IF bid IS NOT NULL THEN
  SELECT jsonb_build_object('id',bid,'opponents',coalesce(jsonb_agg(jsonb_build_object('id',pr.id,'login',pr.login,'level',pr.level,'side',pr.side)),'[]')) INTO duel FROM public.pvp_members other JOIN public.profiles pr ON pr.id=other.user_id WHERE other.battle_id=bid AND other.fighting AND other.team<>(SELECT own.team FROM public.pvp_members own WHERE own.battle_id=bid AND own.user_id=_target);
 END IF;
 RETURN jsonb_build_object('until',u,'server_now',now(),'mob',mob,'duel',duel,'online',public.pvp_target_online(_target),'attacked_by',CASE WHEN bid IS NULL THEN public.pvp_absent_attacker(_target) END);
END $function$;
DO $do$
DECLARE d text := pg_get_functiondef('public.pvp_action'::regproc);
 o text := $q$IF q.id IS NULL THEN RAISE EXCEPTION 'Rəqib tapılmadı'; END IF;$q$;
BEGIN
 IF position('pvp_target_online' in d)=0 THEN
  IF position(o in d)=0 THEN RAISE EXCEPTION 'pvp_action anchor missing'; END IF;
  d := replace(d, o, o || $q$
  IF NOT public.pvp_target_online(q.id) THEN RAISE EXCEPTION 'Oyunçu oyunda deyil. Yalnız onlayn olan döyüşçülərə hücum etmək olar'; END IF;
  IF public.pvp_absent_attacker(q.id) IS NOT NULL THEN RAISE EXCEPTION 'Bu oyunçuya artıq hücum olunub. Oyuna qayıdana qədər yenidən hücum etmək olmaz'; END IF;$q$);
  EXECUTE d;
 END IF;
END $do$;