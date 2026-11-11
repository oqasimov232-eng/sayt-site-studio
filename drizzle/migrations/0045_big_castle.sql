CREATE TABLE public.player_big_castle (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 x integer NOT NULL DEFAULT 1 CHECK (x BETWEEN 1 AND 10),
 y integer NOT NULL DEFAULT 1 CHECK (y BETWEEN 1 AND 12),
 chest integer CHECK (chest BETWEEN 1 AND 5),
 encounter_mob uuid REFERENCES public.game_mobs(id) ON DELETE SET NULL,
 message text
);
GRANT SELECT ON public.player_big_castle TO authenticated;
GRANT ALL ON public.player_big_castle TO service_role;
ALTER TABLE public.player_big_castle ENABLE ROW LEVEL SECURITY;
CREATE POLICY big_castle_read_own ON public.player_big_castle FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE FUNCTION public.big_castle_tile(_x integer, _y integer) RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
 SELECT CASE WHEN _x<1 OR _x>10 OR _y<1 OR _y>12 THEN NULL
  WHEN _x=1 AND _y=1 THEN 'empty'
  ELSE (SELECT CASE WHEN h<7 THEN 'empty' WHEN h<10 THEN '12' ELSE (ARRAY['1','3','6','7','8','11','16','17','18','20','21'])[(h-10)%11+1] END
        FROM (SELECT abs(hashtext('bc'||_x||':'||_y))%21 AS h) s) END $$;
GRANT EXECUTE ON FUNCTION public.big_castle_tile(integer,integer) TO authenticated;

CREATE FUNCTION public.castle_big_action(_action text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c public.player_big_castle; lvl int; nx int; ny int; t text; r float; k int; b uuid; active_b uuid; it game_items; rar text; owned uuid; pid uuid; msg text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 IF _action IS NULL OR _action NOT IN ('enter','up','down','left','right','search','change','attack') THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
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
  IF t IS NULL OR t='12' THEN RAISE EXCEPTION 'Bu istiqamətə hərəkət mümkün deyil'; END IF;
  c.x:=nx; c.y:=ny;
 ELSIF _action='search' THEN
  IF c.encounter_mob IS NOT NULL THEN RAISE EXCEPTION 'Mob qarşınızı kəsib'; END IF;
  IF big_castle_tile(c.x,c.y)='empty' THEN RAISE EXCEPTION 'Burada axtarmaq üçün maneə yoxdur'; END IF;
  r := random();
  IF r < 0.5 THEN
   SELECT id INTO c.encounter_mob FROM game_mobs WHERE level=lvl ORDER BY random() LIMIT 1;
   IF c.encounter_mob IS NULL THEN c.message:='Heç nə tapılmadı.'; END IF;
  ELSIF r < 0.65 THEN
   IF c.chest IS NULL THEN c.chest := 1+floor(random()*5)::int; c.message:='Siz '||c.chest||' nömrəli sandıq tapdınız! İndi onun açarını tapın.';
   ELSE c.message:='Heç nə tapılmadı.'; END IF;
  ELSIF r < 0.8 THEN
   k := 1+floor(random()*5)::int;
   IF c.chest IS NULL THEN c.message:='Siz '||k||' nömrəli açar tapdınız, lakin sizdə sandıq yoxdur.';
   ELSIF k<>c.chest THEN c.message:='Təəssüf ki, bu açar sizin sandığı açmır.';
   ELSE
    r := random();
    IF r < 0.05 THEN
     SELECT id INTO pid FROM game_consumables WHERE kind='stone' AND boost_pct=5 AND name ILIKE '%ağ%' LIMIT 1;
     IF pid IS NOT NULL THEN INSERT INTO player_consumables(user_id,consumable_id,kind) VALUES(auth.uid(),pid,'stone'); msg:='Ağ Almaz'; END IF;
    ELSIF r < 0.35 THEN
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
END $$;
REVOKE ALL ON FUNCTION public.castle_big_action(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.castle_big_action(text) TO authenticated;