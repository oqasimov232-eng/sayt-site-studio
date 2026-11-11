ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS vip_until timestamptz;

CREATE OR REPLACE FUNCTION public.is_vip(_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT coalesce((SELECT vip_until > now() FROM public.profiles WHERE id=_uid), false) $$;

CREATE OR REPLACE FUNCTION public.buy_vip(_days integer) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ DECLARE p public.profiles; cost int; until timestamptz; BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF _days NOT IN (1,30) THEN RAISE EXCEPTION 'Müddəti seçin'; END IF;
 cost := CASE WHEN _days=1 THEN 150 ELSE 1500 END;
 SELECT * INTO p FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 IF p.brilliant < cost THEN RAISE EXCEPTION 'Brilliant kifayət etmir'; END IF;
 until := greatest(coalesce(p.vip_until, now()), now()) + make_interval(days=>_days);
 UPDATE public.profiles SET brilliant=brilliant-cost, vip_until=until WHERE id=p.id;
 INSERT INTO public.system_messages(user_id,body) VALUES(p.id, p.login||', siz '||_days||' günlük VIP statusu '||cost||' Brilliant-a aldınız.');
 RETURN until; END $$;

CREATE OR REPLACE FUNCTION public.buy_avatar(_avatar_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE p public.profiles; product public.game_visual_products; cost int;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 SELECT * INTO p FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
 SELECT * INTO product FROM public.game_visual_products WHERE id=_avatar_id AND kind='avatar' AND in_shop FOR SHARE;
 IF product.id IS NULL THEN RAISE EXCEPTION 'Avatar tapılmadı'; END IF;
 IF EXISTS(SELECT 1 FROM public.player_avatars WHERE user_id=p.id AND product_id=product.id) THEN RAISE EXCEPTION 'Bu avatar artıq aktivdir'; END IF;
 cost := CASE WHEN p.vip_until > now() THEN 0 ELSE product.price_brilliant END;
 IF p.brilliant<cost THEN RAISE EXCEPTION 'Brilliant kifayət etmir'; END IF;
 UPDATE public.profiles SET brilliant=brilliant-cost WHERE id=p.id;
 INSERT INTO public.player_avatars(user_id,product_id,image_url,price_paid) VALUES(p.id,product.id,product.image_url,cost) ON CONFLICT(user_id) DO UPDATE SET product_id=excluded.product_id,image_url=excluded.image_url,price_paid=excluded.price_paid,created_at=now();
END $function$;

CREATE OR REPLACE FUNCTION public.mob_battle_hit(_id uuid, _attack integer, _defend integer)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE bt mob_battles; m game_mobs; s record; nick text; z text[] := ARRAY['Başa','Sinəyə','Gövdəyə','Ayağa'];
  ma int; md int; lines jsonb := '[]'; dmg int; crit bool; st text; plvl int; it game_items; rar text; cnt int; owned_id uuid;
BEGIN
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
  UPDATE mob_battles SET mob_hp=bt.mob_hp, player_hp=bt.player_hp, player_max=bt.player_max, status=st,
    round = CASE WHEN st='active' THEN round+1 ELSE round END,
    log = jsonb_build_array(jsonb_build_object('round', bt.round, 'lines', lines)) || log WHERE id=_id;
  IF st='won' THEN
    UPDATE profiles SET wins=wins+1, exp=exp+CASE WHEN vip_until > now() THEN 32 ELSE 16 END, gold=gold+10 WHERE id=auth.uid();
    PERFORM public.apply_level_up(auth.uid());
    IF m.level < plvl THEN
      UPDATE mob_battles SET drop_note='Öz levelinizə bərabər və ya yuxarı moblarla döyüşdükdə əşya qazanacaqsınız.' WHERE id=_id;
    ELSIF random() < 0.2 THEN
      SELECT * INTO it FROM game_items WHERE level=m.level AND in_shop ORDER BY random() LIMIT 1;
      SELECT public.bag_item_count(auth.uid()) INTO cnt;
      IF it.id IS NOT NULL AND cnt >= 24 THEN
        UPDATE mob_battles SET drop_note='Çanta dolu olduğu üçün əşya qazana bilmədiniz.' WHERE id=_id;
      ELSIF it.id IS NOT NULL THEN
        rar := CASE WHEN m.level = plvl AND random() < 0.2 THEN 'green' ELSE 'blue' END;
        INSERT INTO player_items(user_id,item_id,price_paid,rarity,stats) VALUES(auth.uid(), it.id, it.price_gold, rar, public.roll_item_stats(it, rar)) RETURNING id INTO owned_id;
        UPDATE mob_battles SET drop_item=it.id, drop_rarity=rar, drop_owned_item=owned_id WHERE id=_id;
      END IF;
    END IF;
  ELSIF st='lost' THEN UPDATE profiles SET losses=losses+1 WHERE id=auth.uid();
  ELSIF st='draw' THEN UPDATE profiles SET draws=draws+1 WHERE id=auth.uid(); END IF;
END $function$;

GRANT EXECUTE ON FUNCTION public.buy_vip(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_vip(uuid) TO authenticated;