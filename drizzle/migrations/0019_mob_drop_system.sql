ALTER TABLE public.player_items ADD COLUMN IF NOT EXISTS rarity text NOT NULL DEFAULT 'normal', ADD COLUMN IF NOT EXISTS stats jsonb;
ALTER TABLE public.mob_battles ADD COLUMN IF NOT EXISTS drop_item uuid, ADD COLUMN IF NOT EXISTS drop_rarity text, ADD COLUMN IF NOT EXISTS drop_note text;

CREATE OR REPLACE FUNCTION public.player_battle_stats(_uid uuid, OUT dmin integer, OUT dmax integer, OUT hp integer, OUT def integer, OUT crit integer, OUT acrit integer, OUT dodge integer, OUT adodge integer)
 RETURNS record LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT p.damage_min + coalesce(sum(g.damage_min),0)::int, p.damage_max + coalesce(sum(g.damage_max),0)::int,
    p.hp + coalesce(sum(g.hp),0)::int, p.defense + coalesce(sum(g.defense),0)::int,
    p.crit + coalesce(sum(coalesce((pi.stats->>'crit')::int, g.crit)),0)::int,
    p.anti_crit + coalesce(sum(coalesce((pi.stats->>'anti_crit')::int, g.anti_crit)),0)::int,
    p.dodge + coalesce(sum(coalesce((pi.stats->>'dodge')::int, g.dodge)),0)::int,
    p.anti_dodge + coalesce(sum(coalesce((pi.stats->>'anti_dodge')::int, g.anti_dodge)),0)::int
  FROM profiles p LEFT JOIN player_items pi ON pi.user_id=p.id AND pi.equipped LEFT JOIN game_items g ON g.id=pi.item_id
  WHERE p.id=_uid GROUP BY p.id;
$$;

CREATE OR REPLACE FUNCTION public.roll_item_stats(_it public.game_items, _rarity text)
 RETURNS jsonb LANGUAGE plpgsql VOLATILE SET search_path TO 'public'
AS $$
DECLARE keys text[] := ARRAY['crit','anti_crit','dodge','anti_dodge']; present text[] := '{}'; k text; base int;
  keep int; kept text[]; bonus text[]; res jsonb := '{}'; pct numeric; maxb int := CASE WHEN _rarity='green' THEN 24 ELSE 10 END;
BEGIN
  FOREACH k IN ARRAY keys LOOP
    base := (to_jsonb(_it)->>k)::int;
    IF base > 0 THEN present := present || k; ELSE res := res || jsonb_build_object(k, 0); END IF;
  END LOOP;
  IF coalesce(array_length(present,1),0) = 0 THEN RETURN res; END IF;
  keep := 1 + floor(random()*array_length(present,1))::int;
  SELECT array_agg(x) INTO kept FROM (SELECT x FROM unnest(present) x ORDER BY random() LIMIT keep) s;
  SELECT array_agg(x) INTO bonus FROM (SELECT x FROM unnest(kept) x ORDER BY random() LIMIT (floor(random()*3))::int) s;
  FOREACH k IN ARRAY present LOOP
    base := (to_jsonb(_it)->>k)::int;
    IF NOT (k = ANY(kept)) THEN res := res || jsonb_build_object(k, 0);
    ELSIF bonus IS NOT NULL AND k = ANY(bonus) THEN pct := 5 + random()*(maxb-5); res := res || jsonb_build_object(k, round(base*(1+pct/100))::int);
    ELSE pct := -10 + random()*20; res := res || jsonb_build_object(k, greatest(round(base*(1+pct/100))::int, 1));
    END IF;
  END LOOP;
  RETURN res;
END $$;
REVOKE EXECUTE ON FUNCTION public.roll_item_stats(public.game_items, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.item_trade_message()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE nick text; iname text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT login INTO nick FROM public.profiles WHERE id = NEW.user_id;
    SELECT name INTO iname FROM public.game_items WHERE id = NEW.item_id;
    IF NEW.rarity <> 'normal' THEN
      INSERT INTO public.system_messages(user_id, body) VALUES (NEW.user_id, nick || ', siz mobdan "' || iname || '" (' || CASE WHEN NEW.rarity='green' THEN 'Yaşıl' ELSE 'Göy' END || ') eşyasını qazandınız.');
    ELSE
      INSERT INTO public.system_messages(user_id, body) VALUES (NEW.user_id, nick || ', siz "' || iname || '" eşyasını ' || NEW.price_paid || ' qızıla aldınız.');
    END IF;
    RETURN NEW;
  ELSE
    SELECT login INTO nick FROM public.profiles WHERE id = OLD.user_id;
    IF nick IS NULL THEN RETURN OLD; END IF;
    SELECT name INTO iname FROM public.game_items WHERE id = OLD.item_id;
    INSERT INTO public.system_messages(user_id, body) VALUES (OLD.user_id, nick || ', siz "' || iname || '" eşyasını ' || (OLD.price_paid / 2) || ' qızıla satdınız.');
    RETURN OLD;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.mob_battle_hit(_id uuid, _attack integer, _defend integer)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE bt mob_battles; m game_mobs; s record; nick text; z text[] := ARRAY['Başa','Sinəyə','Gövdəyə','Ayağa'];
  ma int; md int; lines jsonb := '[]'; dmg int; crit bool; st text; plvl int; it game_items; rar text; cnt int;
BEGIN
  IF _attack NOT BETWEEN 0 AND 3 OR _defend NOT BETWEEN 0 AND 3 THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
  SELECT * INTO bt FROM mob_battles WHERE id=_id AND user_id=auth.uid() AND status='active' FOR UPDATE;
  IF bt.id IS NULL THEN RAISE EXCEPTION 'Döyüş tapılmadı'; END IF;
  SELECT * INTO m FROM game_mobs WHERE id=bt.mob_id;
  SELECT * INTO s FROM player_battle_stats(auth.uid());
  SELECT login, level INTO nick, plvl FROM profiles WHERE id=auth.uid();
  ma := floor(random()*4)::int; md := floor(random()*4)::int;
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
    IF m.level < plvl THEN
      UPDATE mob_battles SET drop_note='Öz levelinizə bərabər və ya yuxarı moblarla döyüşdükdə əşya qazanacaqsınız.' WHERE id=_id;
    ELSIF random() < 0.2 THEN
      SELECT * INTO it FROM game_items WHERE level=m.level AND in_shop ORDER BY random() LIMIT 1;
      SELECT count(*) INTO cnt FROM player_items WHERE user_id=auth.uid() AND NOT equipped;
      IF it.id IS NOT NULL AND cnt >= 24 THEN
        UPDATE mob_battles SET drop_note='Çanta dolu olduğu üçün əşya qazana bilmədiniz.' WHERE id=_id;
      ELSIF it.id IS NOT NULL THEN
        rar := CASE WHEN m.level = plvl AND random() < 0.2 THEN 'green' ELSE 'blue' END;
        INSERT INTO player_items(user_id,item_id,price_paid,rarity,stats) VALUES(auth.uid(), it.id, it.price_gold, rar, public.roll_item_stats(it, rar));
        UPDATE mob_battles SET drop_item=it.id, drop_rarity=rar WHERE id=_id;
      END IF;
    END IF;
  ELSIF st='lost' THEN UPDATE profiles SET losses=losses+1 WHERE id=auth.uid();
  ELSIF st='draw' THEN UPDATE profiles SET draws=draws+1 WHERE id=auth.uid(); END IF;
END $function$;