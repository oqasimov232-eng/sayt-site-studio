CREATE OR REPLACE FUNCTION public.castle_big_action(_action text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE c public.player_big_castle; lvl int; nx int; ny int; t text; r float; k int; b uuid; active_b uuid; it game_items; rar text; owned uuid; pid uuid; msg text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 IF _action IS NULL OR _action NOT IN ('enter','up','down','left','right','search','search_up','search_down','search_left','search_right','change','attack') THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
 SELECT level INTO lvl FROM profiles WHERE id=auth.uid() FOR UPDATE;
 INSERT INTO player_big_castle(user_id) VALUES(auth.uid()) ON CONFLICT DO NOTHING;
 SELECT * INTO c FROM player_big_castle WHERE user_id=auth.uid() FOR UPDATE;
 SELECT id INTO active_b FROM mob_battles WHERE user_id=auth.uid() AND status='active' LIMIT 1;
 IF active_b IS NOT NULL THEN RETURN jsonb_build_object('battle',active_b); END IF;
 c.message := NULL;
 IF _action IN ('up','down','left','right') THEN
  IF c.encounter_mob IS NOT NULL THEN RAISE EXCEPTION 'Mob qarşınızı kəsib'; END IF;
  nx := c.x + CASE _action WHEN 'left' THEN -1 WHEN 'right' THEN 1 ELSE 0 END;
  ny := c.y + CASE _action WHEN 'up' THEN -1 WHEN 'down' THEN 1 ELSE 0 END;
  t := big_castle_tile(nx,ny);
  IF t IS NULL OR t<>'empty' THEN RAISE EXCEPTION 'Bu istiqamətə hərəkət mümkün deyil'; END IF;
  c.x:=nx; c.y:=ny;
 ELSIF _action LIKE 'search%' THEN
  IF c.encounter_mob IS NOT NULL THEN RAISE EXCEPTION 'Mob qarşınızı kəsib'; END IF;
  nx := c.x + CASE _action WHEN 'search_left' THEN -1 WHEN 'search_right' THEN 1 ELSE 0 END;
  ny := c.y + CASE _action WHEN 'search_up' THEN -1 WHEN 'search_down' THEN 1 ELSE 0 END;
  t := big_castle_tile(nx,ny);
  IF t IS NULL OR t IN ('empty','12') THEN RAISE EXCEPTION 'Burada axtarmaq üçün maneə yoxdur'; END IF;
  r := random();
  IF r < 0.5 THEN
   SELECT id INTO c.encounter_mob FROM game_mobs WHERE level=lvl ORDER BY random() LIMIT 1;
   IF c.encounter_mob IS NULL THEN c.message:='Heç nə tapılmadı.';
   ELSE
    b := start_mob_battle(c.encounter_mob);
    UPDATE mob_battles SET castle_origin='big' WHERE id=b AND user_id=auth.uid();
    c.encounter_mob := NULL;
   END IF;
  ELSIF r < 0.65 THEN
   IF c.chest IS NULL THEN c.chest := 1+floor(random()*5)::int; c.message:='Siz '||c.chest||' nömrəli sandıq tapdınız! İndi onun açarını tapın.';
   ELSE c.message:='Heç nə tapılmadı.'; END IF;
  ELSIF r < 0.8 THEN
   k := 1+floor(random()*5)::int;
   IF c.chest IS NULL THEN c.message:='Siz '||k||' nömrəli açar tapdınız, lakin sizdə sandıq yoxdur.';
   ELSIF k<>c.chest THEN c.message:='Təəssüf ki, bu açar sizin sandığı açmır.';
   ELSE
    r := random();
    IF r < 0.15 THEN
     SELECT id INTO pid FROM game_consumables WHERE kind='stone' AND (name ILIKE '%ağ%' OR name ILIKE 'ag %') ORDER BY boost_pct LIMIT 1;
     IF pid IS NOT NULL THEN INSERT INTO player_consumables(user_id,consumable_id,kind) VALUES(auth.uid(),pid,'stone'); msg:='Ağ Almaz'; END IF;
    ELSIF r < 0.45 THEN
     SELECT id,name INTO pid,msg FROM game_consumables WHERE kind='potion' AND boost_pct IN (5,10) ORDER BY random() LIMIT 1;
     IF pid IS NOT NULL THEN INSERT INTO player_consumables(user_id,consumable_id,kind) VALUES(auth.uid(),pid,'potion'); END IF;
    END IF;
    IF msg IS NULL THEN
     SELECT * INTO it FROM game_items WHERE level=lvl AND in_shop ORDER BY random() LIMIT 1;
     IF it.id IS NOT NULL THEN
      rar := CASE WHEN random()<0.2 THEN 'green' ELSE 'blue' END;
      INSERT INTO player_items(user_id,item_id,price_paid,rarity,stats,finder_id) VALUES(auth.uid(),it.id,it.price_gold,rar,roll_item_stats(it,rar),auth.uid()) RETURNING id INTO owned;
      msg := it.name;
     END IF;
    END IF;
    c.message := 'Sandıq açıldı! Siz qazandınız: '||coalesce(msg,'heç nə');
    c.chest := NULL;
   END IF;
  ELSE c.message:='Heç nə tapılmadı.'; END IF;
 ELSIF _action='change' THEN
  IF c.encounter_mob IS NULL THEN RAISE EXCEPTION 'Mob tapılmadı'; END IF;
  SELECT id INTO c.encounter_mob FROM game_mobs WHERE level=lvl ORDER BY (id=c.encounter_mob), random() LIMIT 1;
 ELSIF _action='attack' THEN
  IF c.encounter_mob IS NULL THEN RAISE EXCEPTION 'Mob tapılmadı'; END IF;
  b := start_mob_battle(c.encounter_mob);
  UPDATE mob_battles SET castle_origin='big' WHERE id=b AND user_id=auth.uid();
  c.encounter_mob := NULL;
 END IF;
 UPDATE player_big_castle SET x=c.x,y=c.y,chest=c.chest,encounter_mob=c.encounter_mob,message=c.message WHERE user_id=auth.uid();
 RETURN jsonb_build_object('battle',b);
END $function$;

CREATE OR REPLACE FUNCTION public.big_castle_tiles(_x int,_y int) RETURNS jsonb LANGUAGE sql STABLE SET search_path TO 'public' AS $$
 SELECT jsonb_agg(r ORDER BY dy) FROM (SELECT dy, jsonb_agg(public.big_castle_tile(_x+dx,_y+dy) ORDER BY dx) r FROM generate_series(-2,2) dy, generate_series(-2,2) dx GROUP BY dy) s $$;
GRANT EXECUTE ON FUNCTION public.big_castle_tiles(int,int) TO authenticated;