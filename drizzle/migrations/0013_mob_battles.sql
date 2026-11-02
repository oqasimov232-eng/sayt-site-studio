ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS energy_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE public.mob_battles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  mob_id uuid NOT NULL REFERENCES public.game_mobs(id) ON DELETE CASCADE,
  round int NOT NULL DEFAULT 1,
  player_hp int NOT NULL, player_max int NOT NULL,
  mob_hp int NOT NULL, mob_max int NOT NULL,
  status text NOT NULL DEFAULT 'active',
  log jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.mob_battles TO authenticated;
GRANT ALL ON public.mob_battles TO service_role;
ALTER TABLE public.mob_battles ENABLE ROW LEVEL SECURITY;
CREATE POLICY battles_read_own ON public.mob_battles FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.regen_energy(_uid uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE m int;
BEGIN
  SELECT floor(EXTRACT(EPOCH FROM now() - energy_at)/60)::int INTO m FROM profiles WHERE id=_uid;
  IF m IS NULL OR m < 1 THEN RETURN; END IF;
  UPDATE profiles SET energy = CASE WHEN energy >= 50 THEN energy ELSE least(50, energy + m) END,
    energy_at = CASE WHEN energy + m >= 50 THEN now() ELSE energy_at + make_interval(mins => m) END
  WHERE id=_uid;
END $$;
REVOKE EXECUTE ON FUNCTION public.regen_energy(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.player_heartbeat() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE d date := (now() AT TIME ZONE 'Asia/Baku')::date;
BEGIN
 IF auth.uid() IS NULL THEN RETURN; END IF;
 PERFORM public.regen_energy(auth.uid());
 IF EXISTS(SELECT 1 FROM public.player_preferences WHERE user_id=auth.uid() AND NOT show_online) THEN DELETE FROM public.player_presence WHERE user_id=auth.uid(); RETURN; END IF;
 INSERT INTO public.player_presence(user_id,last_seen,today_date,today_seconds) VALUES(auth.uid(),now(),d,0)
 ON CONFLICT(user_id) DO UPDATE SET
  today_seconds = CASE WHEN player_presence.today_date <> d THEN 0
    WHEN now() - player_presence.last_seen < interval '2 minutes' THEN player_presence.today_seconds + GREATEST(0, EXTRACT(EPOCH FROM now() - player_presence.last_seen)::int)
    ELSE player_presence.today_seconds END,
  today_date = d, last_seen = now();
END $function$;

CREATE OR REPLACE FUNCTION public.player_battle_stats(_uid uuid, OUT dmin int, OUT dmax int, OUT hp int, OUT def int, OUT crit int, OUT acrit int, OUT dodge int, OUT adodge int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT p.damage_min + coalesce(sum(g.damage_min),0)::int, p.damage_max + coalesce(sum(g.damage_max),0)::int,
    p.hp + coalesce(sum(g.hp),0)::int, p.defense + coalesce(sum(g.defense),0)::int,
    p.crit + coalesce(sum(g.crit),0)::int, p.anti_crit + coalesce(sum(g.anti_crit),0)::int,
    p.dodge + coalesce(sum(g.dodge),0)::int, p.anti_dodge + coalesce(sum(g.anti_dodge),0)::int
  FROM profiles p LEFT JOIN player_items pi ON pi.user_id=p.id AND pi.equipped LEFT JOIN game_items g ON g.id=pi.item_id
  WHERE p.id=_uid GROUP BY p.id;
$$;
REVOKE EXECUTE ON FUNCTION public.player_battle_stats(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.start_mob_battle(_mob uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b uuid; m game_mobs; e int; lvl int; s record;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
  SELECT id INTO b FROM mob_battles WHERE user_id=auth.uid() AND status='active' LIMIT 1;
  IF b IS NOT NULL THEN RETURN b; END IF;
  SELECT * INTO m FROM game_mobs WHERE id=_mob;
  IF m.id IS NULL THEN RAISE EXCEPTION 'Mob tapılmadı'; END IF;
  PERFORM regen_energy(auth.uid());
  SELECT energy, level INTO e, lvl FROM profiles WHERE id=auth.uid() FOR UPDATE;
  IF m.level < lvl-1 OR m.level > lvl+1 THEN RAISE EXCEPTION 'Bu mob sizin mərhələyə uyğun deyil'; END IF;
  IF e < 1 THEN RAISE EXCEPTION 'Sizin enerji tükənib, gözləyin'; END IF;
  UPDATE profiles SET energy=energy-1, energy_at = CASE WHEN energy>=50 THEN now() ELSE energy_at END WHERE id=auth.uid();
  SELECT * INTO s FROM player_battle_stats(auth.uid());
  INSERT INTO mob_battles(user_id,mob_id,player_hp,player_max,mob_hp,mob_max) VALUES(auth.uid(),m.id,greatest(s.hp,1),greatest(s.hp,1),greatest(m.hp,1),greatest(m.hp,1)) RETURNING id INTO b;
  RETURN b;
END $$;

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
  IF st='won' THEN UPDATE profiles SET wins=wins+1, exp=exp+16, gold=gold+10 WHERE id=auth.uid();
  ELSIF st='lost' THEN UPDATE profiles SET losses=losses+1 WHERE id=auth.uid();
  ELSIF st='draw' THEN UPDATE profiles SET draws=draws+1 WHERE id=auth.uid(); END IF;
END $$;