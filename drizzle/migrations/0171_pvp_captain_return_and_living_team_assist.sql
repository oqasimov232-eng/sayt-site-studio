DO $patch$
DECLARE d text; old text;
BEGIN
 d:=pg_get_functiondef('public.pvp_resolve(uuid)'::regprocedure);
 old:='FOR a IN SELECT DISTINCT ON (team) * FROM public.pvp_members pm WHERE battle_id=_battle AND hp>0 AND NOT EXISTS(SELECT 1 FROM public.pvp_members current WHERE current.battle_id=_battle AND current.team=pm.team AND current.fighting) ORDER BY team,user_id LOOP';
 IF position(old in d)=0 THEN RAISE EXCEPTION 'PvP captain return anchor missing'; END IF;
 EXECUTE replace(d,old,'FOR a IN SELECT DISTINCT ON (pm.team) pm.* FROM public.pvp_members pm WHERE battle_id=_battle AND hp>0 AND NOT EXISTS(SELECT 1 FROM public.pvp_members current WHERE current.battle_id=_battle AND current.team=pm.team AND current.fighting) ORDER BY pm.team,CASE WHEN pm.user_id=(CASE WHEN pm.team=0 THEN b.attacker_id ELSE b.defender_id END) THEN 0 ELSE 1 END,pm.user_id DESC LOOP');
END $patch$;

CREATE OR REPLACE FUNCTION public.pvp_assist_join(_battle uuid,_target uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b public.pvp_battles; target_member public.pvp_members; p public.profiles; q public.profiles; s record;
BEGIN
 PERFORM public.assert_game_access();
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 IF _target IS NULL OR _target=auth.uid() THEN RAISE EXCEPTION 'Kömək ediləcək oyunçunu seçin'; END IF;
 SELECT * INTO b FROM public.pvp_battles WHERE id=_battle AND status='active' FOR UPDATE;
 IF b.id IS NULL THEN RAISE EXCEPTION 'Döyüş artıq bitib'; END IF;
 PERFORM public.pvp_resolve(b.id);
 SELECT * INTO b FROM public.pvp_battles WHERE id=_battle;
 IF b.status<>'active' THEN RAISE EXCEPTION 'Döyüş artıq bitib'; END IF;
 IF b.is_duel OR b.is_group THEN RAISE EXCEPTION 'Bu döyüşə birbaşa köməkçi qoşula bilməz'; END IF;
 IF _target NOT IN(b.attacker_id,b.defender_id) THEN RAISE EXCEPTION 'Yalnız hücum edən və ya hücuma məruz qalan seçilə bilər'; END IF;
 SELECT * INTO target_member FROM public.pvp_members WHERE battle_id=b.id AND user_id=_target AND active;
 IF target_member.user_id IS NULL THEN RAISE EXCEPTION 'Seçilən oyunçu artıq döyüşdə deyil'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=b.id AND team=target_member.team AND active AND hp>0) THEN RAISE EXCEPTION 'Seçilən tərəfdə sağ qalan oyunçu yoxdur'; END IF;
 PERFORM 1 FROM public.profiles WHERE id IN(auth.uid(),_target) ORDER BY id FOR UPDATE;
 SELECT * INTO p FROM public.profiles WHERE id=_target;
 SELECT * INTO q FROM public.profiles WHERE id=auth.uid();
 IF NOT public.pvp_help_allowed(p.side,p.level,q.side,q.level) THEN RAISE EXCEPTION 'Köməkçi seçilən oyunçu ilə eyni mövqedə və ən çox 1 səviyyə fərqi ilə olmalıdır'; END IF;
 IF q.shield_until>now() OR public.pvp_current(q.id) IS NOT NULL THEN RAISE EXCEPTION 'Döyüşə qoşulmaq mümkün deyil'; END IF;
 IF EXISTS(SELECT 1 FROM public.mob_battles WHERE user_id=q.id AND status='active') OR EXISTS(SELECT 1 FROM public.dragon_members WHERE user_id=q.id AND active) OR EXISTS(SELECT 1 FROM public.zombie_members WHERE user_id=q.id AND active) THEN RAISE EXCEPTION 'Başqa döyüşdəsiniz'; END IF;
 IF EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=b.id AND user_id=q.id) THEN RAISE EXCEPTION 'Siz artıq bu döyüşdəsiniz'; END IF;
 SELECT * INTO s FROM public.player_battle_stats(q.id);
 INSERT INTO public.pvp_members(battle_id,user_id,team,hp,max_hp,stats,fighting) VALUES(b.id,q.id,target_member.team,greatest(s.hp,1),greatest(s.hp,1),to_jsonb(s),false);
 RETURN jsonb_build_object('battle',b.id);
END $$;
REVOKE ALL ON FUNCTION public.pvp_assist_join(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pvp_assist_join(uuid,uuid) TO authenticated;