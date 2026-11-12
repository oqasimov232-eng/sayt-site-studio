REVOKE ALL ON public.pvp_battles,public.pvp_members,public.pvp_invitations FROM anon,authenticated;
GRANT SELECT ON public.pvp_battles,public.pvp_members,public.pvp_invitations TO authenticated;
GRANT ALL ON public.pvp_battles,public.pvp_members,public.pvp_invitations TO service_role;
CREATE OR REPLACE FUNCTION public.pvp_resolve(_battle uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b pvp_battles; a pvp_members; d pvp_members; dmg integer; critical boolean; lines jsonb:='[]'; z text[]:=ARRAY['Başa','Sinəyə','Gövdəyə','Ayağa']; an text; dn text; h0 integer; h1 integer; fighters jsonb;
BEGIN
 SELECT * INTO b FROM public.pvp_battles WHERE id=_battle AND status='active' FOR UPDATE;
 IF b.id IS NULL THEN RETURN; END IF;
 IF b.deadline>now() AND EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=_battle AND hp>0 AND attack IS NULL) THEN RETURN; END IF;
 IF b.deadline<=now() THEN
  FOR a IN SELECT * FROM public.pvp_members WHERE battle_id=_battle AND hp>0 AND attack IS NULL LOOP
   SELECT login INTO an FROM public.profiles WHERE id=a.user_id;
   lines:=lines||to_jsonb(an||' vaxtında zərbə seçmədi.');
   UPDATE public.pvp_members SET hp=0 WHERE battle_id=_battle AND user_id=a.user_id;
  END LOOP;
 END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(pm) ORDER BY pm.user_id),'[]') INTO fighters FROM public.pvp_members pm WHERE battle_id=_battle AND hp>0 AND attack IS NOT NULL;
 FOR a IN SELECT * FROM jsonb_populate_recordset(NULL::public.pvp_members,fighters) LOOP
  SELECT * INTO d FROM jsonb_populate_recordset(NULL::public.pvp_members,fighters) target WHERE target.team<>a.team ORDER BY target.user_id LIMIT 1;
  IF d.user_id IS NULL THEN CONTINUE; END IF;
  SELECT login INTO an FROM public.profiles WHERE id=a.user_id;
  SELECT login INTO dn FROM public.profiles WHERE id=d.user_id;
  IF a.attack=d.defend OR a.attack=(d.defend+1)%4 THEN
   lines:=lines||to_jsonb(an||' vurdu '||z[a.attack+1]||', '||dn||' zərbəni dəf etdi');
  ELSIF (a.stats->>'dodge')::integer<(d.stats->>'dodge')::integer AND random()<0.5 THEN
   lines:=lines||to_jsonb(an||' vurdu '||z[a.attack+1]||', '||dn||' yayındı');
  ELSE
   dmg:=(a.stats->>'dmin')::integer+floor(random()*(greatest((a.stats->>'dmax')::integer-(a.stats->>'dmin')::integer,0)+1))::integer;
   critical:=(a.stats->>'crit')::integer>(d.stats->>'acrit')::integer AND random()<0.5;
   IF critical THEN dmg:=dmg+(a.stats->>'crit')::integer; END IF;
   dmg:=greatest(dmg-(d.stats->>'def')::integer,1);
   UPDATE public.pvp_members SET hp=greatest(hp-dmg,0) WHERE battle_id=_battle AND user_id=d.user_id RETURNING hp INTO d.hp;
   lines:=lines||to_jsonb(an||' vurdu '||z[a.attack+1]||' '||dmg||CASE WHEN critical THEN '(krit)' ELSE '' END||', '||dn||' ('||d.hp||'/'||d.max_hp||')');
  END IF;
 END LOOP;
 SELECT coalesce(sum(hp) FILTER(WHERE team=0),0),coalesce(sum(hp) FILTER(WHERE team=1),0) INTO h0,h1 FROM public.pvp_members WHERE battle_id=_battle;
 UPDATE public.pvp_battles SET log=jsonb_build_array(jsonb_build_object('round',b.round,'lines',lines))||log WHERE id=_battle;
 IF h0=0 OR h1=0 THEN PERFORM public.pvp_finish(_battle,CASE WHEN h0=0 AND h1=0 THEN NULL WHEN h0=0 THEN 1 ELSE 0 END);
 ELSE
  UPDATE public.pvp_battles SET round=round+1,deadline=now()+interval '120 seconds' WHERE id=_battle;
  UPDATE public.pvp_members SET attack=NULL,defend=NULL WHERE battle_id=_battle;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.pvp_resolve(uuid) FROM PUBLIC,anon,authenticated;