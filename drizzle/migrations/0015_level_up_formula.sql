COMMENT ON TABLE public.profiles IS 'Player profile; exp accumulates for life, level-up when total exp reaches 512*(2^level-1) - see apply_level_up';

CREATE OR REPLACE FUNCTION public.apply_level_up(_uid uuid) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE lvl int; ex int; old_lvl int;
BEGIN
  SELECT level, exp INTO lvl, old_lvl FROM profiles WHERE id=_uid FOR UPDATE;
  SELECT exp INTO ex FROM profiles WHERE id=_uid;
  WHILE ex >= 512 * (power(2, lvl)::numeric - 1) LOOP
    lvl := lvl + 1;
  END LOOP;
  IF lvl <> old_lvl THEN
    UPDATE profiles SET level=lvl WHERE id=_uid;
  END IF;
  RETURN lvl;
END $$;
REVOKE EXECUTE ON FUNCTION public.apply_level_up(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.mob_battle_hit(_id uuid, _attack int, _defend int) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE bt mob_battles; m game_mobs; s record; nick text; z text[] := ARRAY['Başa','Sinəyə','Gövdəyə','Ayağa'];
  ma int; md int; lines jsonb := '[]'; dmg int; crit bool; st text;
BEGIN
  IF _attack NOT BETWEEN 0 AND 3 OR _defend NOT BETWEEN 0 AND 3 THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
  SELECT * INTO bt FROM mob_battles WHERE id=_id AND user_id=auth.uid() AND status='active' FOR UPDATE;
  IF bt.id IS NULL THEN RAISE EXCEPTION 'Döyüş tapılmadı'; END IF;
  SELECT * INTO m FROM game_mobs WHERE id=bt.mob_id;
  SELECT * INTO s FROM player_battle_stats(auth.uid());
  SELECT login INTO nick FROM profiles WHERE id=auth.uid();
  ma := floor(random()*4)::int; md := floor(random()*4)::int;
  -- player hits mob
  IF _attack = md OR _attack = (md+1)%4 THEN
    lines := lines || to_jsonb(nick || ' vurdu ' || z[_attack+1] || ', ' || m.name || ' zərbəni dəf etdi');
  ELSIF s.dodge < m.dodge AND random() < 0.5 THEN
    lines := lines || to_jsonb(nick || ' vurdu ' || z[_attack+1] || ', ' || m.name || ' yayındı');
  ELSE
    dmg := s.dmin + floor(random()*(greatest(s.dmax-s.dmin,0)+1))::int;
    crit := s.crit > m.anti_crit AND random() < 0.5;
    IF crit THEN dmg := dmg + s.crit; END IF;
    dmg := greatest(dmg - m.defense, 1);
    bt.mob_hp := greatest(bt.mob_hp - dmg, 0);
    lines := lines || to_jsonb(nick || ' vurdu ' || z[_attack+1] || ' ' || dmg || CASE WHEN crit THEN '(krit)' ELSE '' END || ', ' || m.name || ' (' || bt.mob_hp || '/' || bt.mob_max || ')');
  END IF;
  -- mob hits player
  IF ma = _defend OR ma = (_defend+1)%4 THEN
    lines := lines || to_jsonb(m.name || ' vurdu ' || z[ma+1] || ', ' || nick || ' zərbəni dəf etdi');
  ELSIF m.dodge < s.dodge AND random() < 0.5 THEN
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
  UPDATE mob_battles SET mob_hp=bt.mob_hp, player_hp=bt.player_hp, status=st,
    round = CASE WHEN st='active' THEN round+1 ELSE round END,
    log = jsonb_build_array(jsonb_build_object('round', bt.round, 'lines', lines)) || log WHERE id=_id;
  IF st='won' THEN
    UPDATE profiles SET wins=wins+1, exp=exp+16, gold=gold+10 WHERE id=auth.uid();
    PERFORM public.apply_level_up(auth.uid());
  ELSIF st='lost' THEN UPDATE profiles SET losses=losses+1 WHERE id=auth.uid();
  ELSIF st='draw' THEN UPDATE profiles SET draws=draws+1 WHERE id=auth.uid(); END IF;
END $$;