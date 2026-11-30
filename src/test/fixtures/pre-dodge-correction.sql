-- Pre-correction live function definitions, used only by isolated SQL regression tests.
CREATE OR REPLACE FUNCTION public.mob_battle_hit(_id uuid, _attack integer, _defend integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE bt mob_battles; m game_mobs; s record; nick text; z text[] := ARRAY['Başa','Sinəyə','Gövdəyə','Ayağa'];
  ma int; md int; lines jsonb := '[]'; dmg int; crit bool; st text; plvl int; it game_items; rar text; cnt int; owned_id uuid;
BEGIN PERFORM public.assert_game_access();
  IF _attack NOT BETWEEN 0 AND 3 OR _defend NOT BETWEEN 0 AND 3 THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
  PERFORM 1 FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
  SELECT * INTO bt FROM mob_battles WHERE id=_id AND user_id=auth.uid() AND status='active' FOR UPDATE;
  IF bt.id IS NULL THEN RAISE EXCEPTION 'Döyüş tapılmadı'; END IF;
  SELECT * INTO m FROM game_mobs WHERE id=bt.mob_id;
  SELECT * INTO s FROM player_battle_stats(auth.uid());
 IF bt.player_max>greatest(s.hp,1) THEN bt.player_hp:=greatest(bt.player_hp-(bt.player_max-greatest(s.hp,1)),0); bt.player_max:=greatest(s.hp,1); END IF;
  SELECT login, level INTO nick, plvl FROM profiles WHERE id=auth.uid();
  ma := floor(random()*4)::int; md := floor(random()*4)::int;
  IF _attack = md OR _attack = (md+1)%4 THEN
    lines := lines || to_jsonb(nick || ' vurdu ' || z[_attack+1] || ', ' || m.name || ' zərbəni dəf etdi');
  ELSIF s.dodge < m.anti_dodge AND random() < 0.5 THEN
    lines := lines || to_jsonb(nick || ' vurdu ' || z[_attack+1] || ', ' || m.name || ' yayındı');
  ELSE
    dmg := s.dmin + floor(random()*(greatest(s.dmax-s.dmin,0)+1))::int;
    crit := s.crit > m.anti_crit AND random() < 0.5;
    IF crit THEN dmg := dmg + s.crit; END IF;
    dmg := greatest(dmg - m.defense, 1);
    bt.mob_hp := greatest(bt.mob_hp - dmg, 0);
    lines := lines || to_jsonb(nick || ' vurdu ' || z[_attack+1] || ' ' || dmg || CASE WHEN crit THEN '(krit)' ELSE '' END || ', ' || m.name || ' (' || bt.mob_hp || '/' || bt.mob_max || ')');
  END IF;
  IF ma = _defend OR ma = (_defend+1)%4 THEN
    lines := lines || to_jsonb(m.name || ' vurdu ' || z[ma+1] || ', ' || nick || ' zərbəni dəf etdi');
  ELSIF m.dodge < s.adodge AND random() < 0.5 THEN
    lines := lines || to_jsonb(m.name || ' vurdu ' || z[ma+1] || ', ' || nick || ' yayındı');
  ELSE
    dmg := m.damage_min + floor(random()*(greatest(m.damage_max-m.damage_min,0)+1))::int;
    crit := m.crit > s.acrit AND random() < 0.5;
    IF crit THEN dmg := dmg + m.crit; END IF;
    dmg := greatest(dmg - s.def, 1);
    bt.player_hp := greatest(bt.player_hp - dmg, 0);
    lines := lines || to_jsonb(m.name || ' vurdu ' || z[ma+1] || ' ' || dmg || CASE WHEN crit THEN '(krit)' ELSE '' END || ', ' || nick || ' (' || bt.player_hp || '/' || bt.player_max || ')');
  END IF;
  st := CASE WHEN bt.mob_hp=0 AND bt.player_hp=0 THEN 'draw' WHEN bt.mob_hp=0 THEN 'won' WHEN bt.player_hp=0 THEN 'lost' ELSE 'active' END;
  UPDATE mob_battles SET mob_hp=bt.mob_hp, player_hp=bt.player_hp, player_max=bt.player_max, status=st,
    round = CASE WHEN st='active' THEN round+1 ELSE round END,
    log = jsonb_build_array(jsonb_build_object('round', bt.round, 'lines', lines)) || log WHERE id=_id;
  SELECT status INTO st FROM public.mob_battles WHERE id=_id;
  IF st='won' THEN
    UPDATE profiles SET wins=wins+1, exp=exp+CASE WHEN vip_until > now() THEN 32 ELSE 16 END, gold=gold+10 WHERE id=auth.uid();
    PERFORM public.apply_level_up(auth.uid());
    IF m.level < plvl THEN
      UPDATE mob_battles SET drop_note='Öz levelinizə bərabər və ya yuxarı moblarla döyüşdükdə əşya qazanacaqsınız.' WHERE id=_id;
    ELSIF random() < 0.2 THEN
      SELECT * INTO it FROM game_items WHERE level=m.level AND in_shop ORDER BY random() LIMIT 1;
      SELECT public.bag_item_count(auth.uid()) INTO cnt;
      IF it.id IS NOT NULL AND cnt >=public.player_bag_capacity(auth.uid()) THEN
        UPDATE mob_battles SET drop_note='Çanta dolu olduğu üçün əşya qazana bilmədiniz.' WHERE id=_id;
      ELSIF it.id IS NOT NULL THEN
        rar := CASE WHEN m.level = plvl AND random() < 0.2 THEN 'green' ELSE 'blue' END;
        INSERT INTO player_items(user_id,item_id,price_paid,rarity,stats) VALUES(auth.uid(), it.id, it.price_gold, rar, public.roll_item_stats(it, rar)) RETURNING id INTO owned_id;
        UPDATE mob_battles SET drop_item=it.id, drop_rarity=rar, drop_owned_item=owned_id WHERE id=_id;
      END IF;
    END IF;
  DECLARE hp20 public.game_consumables; BEGIN IF m.level >= plvl AND random() < 0.02 THEN SELECT * INTO hp20 FROM public.game_consumables WHERE kind='potion' AND potion_stat='heal' AND boost_pct=20 ORDER BY created_at LIMIT 1; IF hp20.id IS NOT NULL THEN INSERT INTO public.player_consumables(user_id,consumable_id,kind,price_paid) VALUES(auth.uid(),hp20.id,'potion',0); UPDATE public.mob_battles SET drop_potion=hp20.id WHERE id=_id; END IF; END IF; END;
  ELSIF st='lost' THEN UPDATE profiles SET losses=losses+1 WHERE id=auth.uid();
  ELSIF st='draw' THEN UPDATE profiles SET draws=draws+1 WHERE id=auth.uid(); END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.pvp_resolve(_battle uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE b pvp_battles; a pvp_members; d pvp_members; dmg integer; critical boolean; lines jsonb:='[]'; z text[]:=ARRAY['Başa','Sinəyə','Gövdəyə','Ayağa']; an text; dn text; h0 integer; h1 integer; fighters jsonb;
BEGIN
 SELECT * INTO b FROM public.pvp_battles WHERE id=_battle AND status='active' FOR UPDATE;
 IF b.id IS NULL THEN RETURN; END IF;
 IF b.deadline>now() AND EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=_battle AND fighting AND hp>0 AND attack IS NULL) THEN RETURN; END IF;
 IF b.deadline<=now() THEN
  FOR a IN SELECT * FROM public.pvp_members WHERE battle_id=_battle AND fighting AND hp>0 AND attack IS NULL LOOP
   SELECT login INTO an FROM public.profiles WHERE id=a.user_id;
   lines:=lines||to_jsonb(an||' vaxtında zərbə seçmədi.');
   UPDATE public.pvp_members SET dead_hp=hp,hp=0 WHERE battle_id=_battle AND user_id=a.user_id;
  END LOOP;
 END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(pm) ORDER BY pm.user_id),'[]') INTO fighters FROM public.pvp_members pm WHERE battle_id=_battle AND fighting AND hp>0 AND attack IS NOT NULL;
 FOR a IN SELECT * FROM jsonb_populate_recordset(NULL::public.pvp_members,fighters) LOOP
  SELECT * INTO d FROM jsonb_populate_recordset(NULL::public.pvp_members,fighters) target WHERE target.team<>a.team ORDER BY target.user_id LIMIT 1;
  IF d.user_id IS NULL THEN CONTINUE; END IF;
  SELECT login INTO an FROM public.profiles WHERE id=a.user_id;
  SELECT login INTO dn FROM public.profiles WHERE id=d.user_id;
  IF a.attack=d.defend OR a.attack=(d.defend+1)%4 THEN
   lines:=lines||to_jsonb(an||' vurdu '||z[a.attack+1]||', '||dn||' zərbəni dəf etdi');
  ELSIF coalesce((a.stats->>'dodge')::integer,0)<coalesce((d.stats->>'adodge')::integer,0) AND random()<0.5 THEN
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
 UPDATE public.pvp_members SET fighting=false WHERE battle_id=_battle AND fighting AND hp=0;
 FOR a IN SELECT DISTINCT ON (team) * FROM public.pvp_members pm WHERE battle_id=_battle AND hp>0 AND NOT EXISTS(SELECT 1 FROM public.pvp_members current WHERE current.battle_id=_battle AND current.team=pm.team AND current.fighting) ORDER BY team,user_id LOOP
  UPDATE public.pvp_members SET fighting=true,switched_at=now() WHERE battle_id=_battle AND user_id=a.user_id;
 END LOOP;
 SELECT coalesce(sum(hp) FILTER(WHERE team=0),0),coalesce(sum(hp) FILTER(WHERE team=1),0) INTO h0,h1 FROM public.pvp_members WHERE battle_id=_battle;
 UPDATE public.pvp_battles SET log=jsonb_build_array(jsonb_build_object('round',b.round,'lines',lines))||log WHERE id=_battle;
 IF h0=0 OR h1=0 THEN PERFORM public.pvp_finish(_battle,CASE WHEN h0=0 AND h1=0 THEN NULL WHEN h0=0 THEN 1 ELSE 0 END);
 ELSE
  UPDATE public.pvp_battles SET round=round+1,deadline=now()+CASE WHEN b.is_duel THEN interval '69 seconds' ELSE interval '120 seconds' END WHERE id=_battle;
  UPDATE public.pvp_members SET attack=NULL,defend=NULL WHERE battle_id=_battle;
 END IF;
END $function$;
