ALTER TABLE public.player_labyrinth ADD COLUMN pending jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE OR REPLACE FUNCTION public.labyrinth_action(_action text, _idx integer DEFAULT NULL, _pos integer DEFAULT NULL, _dir integer DEFAULT NULL, _kind integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE r public.player_labyrinth; mp public.labyrinth_maps; pr public.profiles; today date := (now() AT TIME ZONE 'Asia/Baku')::date;
  st text; b uuid; roll double precision; msg text; pid uuid; pname text; n integer; s record; it public.game_items; rar text; mobid uuid;
  net integer; dm_min integer; dm_max integer; defn integer; hpn integer; k numeric; boss boolean; elapsed numeric := 0; res jsonb; timed boolean := false; gap numeric;
  reward jsonb; total_gold integer := 0; total_exp integer := 0; summary text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
  IF _action IS NULL OR _action NOT IN ('read','enter','chest','fight','exit','leave','tick') THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
  IF _action <> 'read' THEN PERFORM public.assert_game_access(); END IF;
  SELECT * INTO pr FROM profiles WHERE id=auth.uid() FOR UPDATE;
  INSERT INTO player_labyrinth(user_id) VALUES(auth.uid()) ON CONFLICT DO NOTHING;
  SELECT * INTO r FROM player_labyrinth WHERE user_id=auth.uid() FOR UPDATE;
  IF r.day <> today THEN r.day := today; r.entries := 0; END IF;
  IF r.fight_battle IS NOT NULL THEN
    SELECT status INTO st FROM mob_battles WHERE id=r.fight_battle;
    IF st IS DISTINCT FROM 'active' THEN
      IF st='won' AND r.map IS NOT NULL THEN
        IF r.fight_idx = -1 THEN r.boss_dead := true;
        ELSIF NOT (r.fight_idx = ANY(r.mobs)) THEN r.mobs := r.mobs || r.fight_idx; END IF;
      END IF;
      r.fight_battle := NULL; r.fight_idx := NULL;
    END IF;
  END IF;
  IF r.map IS NOT NULL THEN
    SELECT * INTO mp FROM labyrinth_maps WHERE id=r.map;
    gap := extract(epoch FROM clock_timestamp() - coalesce(r.tick_at, clock_timestamp()));
    IF _action IN ('tick','chest','fight','exit') AND gap <= 30 THEN r.used_secs := r.used_secs + gap; END IF;
    r.tick_at := clock_timestamp();
    elapsed := r.used_secs;
    IF elapsed > 3600 OR clock_timestamp() - r.started_at > interval '24 hours' THEN
      r.last_result := jsonb_build_object('finished', false, 'timeout', true, 'chests', cardinality(r.chests), 'mobs', cardinality(r.mobs), 'seconds', 3600, 'loot', r.loot);
      INSERT INTO labyrinth_log(user_id,kind,body) VALUES(auth.uid(),'timeout', '60 dəq 0 san — sona çatmadı. Verilməyən sandıq qazancları: ' || coalesce((SELECT string_agg(value, ', ') FROM jsonb_array_elements_text(r.loot)), 'yoxdur'));
      r.map := NULL; r.fight_battle := NULL; r.fight_idx := NULL; timed := true;
      IF _action NOT IN ('read','enter') THEN _action := 'read'; msg := 'Vaxt bitdi: Labirint bağlandı, sandıq qazancları verilmədi.'; END IF;
    END IF;
    IF NOT timed AND _pos IS NOT NULL AND _pos BETWEEN 0 AND 2600 THEN r.pos := _pos; r.dir := (((coalesce(_dir,0) % 4) + 4) % 4)::smallint; END IF;
  ELSIF _action NOT IN ('read','enter') THEN RAISE EXCEPTION 'Əvvəlcə Labirintə daxil olun.';
  END IF;

  IF _action='enter' THEN
    IF r.map IS NULL THEN
      IF r.entries >= 2 THEN RAISE EXCEPTION 'Bu gün Labirintə 2 dəfə girmisiniz. Sabah yenidən gəlin.'; END IF;
      IF r.entries = 1 THEN
        IF pr.brilliant < 100 THEN RAISE EXCEPTION 'İkinci giriş üçün 100 Brilliant lazımdır.'; END IF;
        UPDATE profiles SET brilliant=brilliant-100 WHERE id=auth.uid();
      END IF;
      SELECT * INTO mp FROM labyrinth_maps ORDER BY random() LIMIT 1;
      r.map := mp.id; r.started_at := clock_timestamp(); r.chests := '{}'; r.mobs := '{}'; r.boss_dead := false;
      r.pos := NULL; r.dir := NULL; r.last_chest_at := NULL; r.loot := '[]'; r.pending := '[]'; r.last_result := NULL;
      r.fight_battle := NULL; r.fight_idx := NULL; r.entries := r.entries + 1; r.used_secs := 0; r.stones := 0; r.tick_at := clock_timestamp(); elapsed := 0;
    END IF;
  ELSIF _action='chest' THEN
    IF _idx IS NULL OR _idx < 0 OR _idx >= cardinality(mp.chest_dists) THEN RAISE EXCEPTION 'Sandıq tapılmadı.'; END IF;
    IF _idx = ANY(r.chests) THEN RAISE EXCEPTION 'Bu sandıq artıq açılıb.'; END IF;
    IF elapsed < mp.chest_dists[_idx+1] * 0.3 OR (r.last_chest_at IS NOT NULL AND clock_timestamp() - r.last_chest_at < interval '3 seconds') THEN
      RAISE EXCEPTION 'Sandıq hələ açılmır, bir az sonra yenidən cəhd edin.';
    END IF;
    roll := random();
    IF roll < 0.045 THEN
      IF r.stones = 0 THEN
        SELECT id,name INTO pid,pname FROM game_consumables WHERE kind='stone' AND CASE WHEN roll < 0.03 THEN (name ILIKE 'ağ%' OR name ILIKE 'ag %') WHEN roll < 0.04 THEN name ILIKE 'sar%' ELSE name ILIKE 'qara%' END ORDER BY boost_pct LIMIT 1;
        IF pid IS NOT NULL THEN
          r.pending := r.pending || jsonb_build_object('type','consumable','id',pid,'kind','stone');
          msg := pname; r.stones := 1;
        END IF;
      END IF;
    ELSIF roll < 0.17 THEN
      SELECT id,name INTO pid,pname FROM game_consumables WHERE kind='potion' AND potion_stat='heal' AND boost_pct=20 ORDER BY created_at LIMIT 1;
      IF pid IS NOT NULL THEN r.pending := r.pending || jsonb_build_object('type','consumable','id',pid,'kind','potion'); msg := pname; END IF;
    ELSIF roll < 0.40 THEN
      n := 20 + floor(random()*41)::int;
      r.pending := r.pending || jsonb_build_object('type','exp','amount',n);
      msg := n || ' təcrübə';
    END IF;
    IF msg IS NULL THEN
      n := 150 + floor(random()*351)::int;
      r.pending := r.pending || jsonb_build_object('type','gold','amount',n);
      msg := n || ' Qızıl';
    END IF;
    r.chests := r.chests || _idx; r.last_chest_at := clock_timestamp(); r.loot := r.loot || to_jsonb(msg);
    msg := 'Sandıq açıldı! İçində ' || msg || ' var. Mükafat yalnız Labirintdən çıxanda veriləcək.';
  ELSIF _action='fight' THEN
    SELECT id INTO b FROM mob_battles WHERE user_id=auth.uid() AND status='active' LIMIT 1;
    IF b IS NULL THEN
      boss := _idx = -1;
      IF _idx IS NULL OR _idx < -1 OR _idx >= mp.mob_count THEN RAISE EXCEPTION 'Rəqib tapılmadı.'; END IF;
      IF boss THEN
        IF r.boss_dead THEN RAISE EXCEPTION 'Meşə Hökmdarı artıq məğlub edilib.'; END IF;
        IF elapsed < mp.exit_dist * 0.3 THEN RAISE EXCEPTION 'Çıxışa hələ çatmamısınız.'; END IF;
      ELSIF _idx = ANY(r.mobs) THEN RAISE EXCEPTION 'Bu rəqib artıq məğlub edilib.';
      END IF;
      SELECT id INTO mobid FROM game_mobs ORDER BY abs(level - pr.level), random() LIMIT 1;
      IF mobid IS NULL THEN RAISE EXCEPTION 'Mob tapılmadı'; END IF;
      b := start_mob_battle(mobid, true);
      SELECT * INTO s FROM player_battle_stats(auth.uid());
      k := CASE WHEN boss THEN 1.0 ELSE 0.78 END;
      defn := least(round(s.def * k), round(s.dmin * 0.45))::int;
      net := greatest(round((s.dmin + s.dmax) / 2.0)::int - defn, 1);
      hpn := CASE WHEN boss THEN greatest(least(round(s.hp * 1.5)::int, net * 7), net * 4) ELSE greatest(least(round(s.hp * 0.78)::int, net * 4), net * 3) END;
      dm_min := least(greatest(round(s.dmin * k)::int, s.def + round(s.hp * (CASE WHEN boss THEN 0.08 ELSE 0.05 END))::int), s.def + round(s.hp * (CASE WHEN boss THEN 0.12 ELSE 0.09 END))::int);
      dm_max := dm_min + round(s.hp * 0.03)::int;
      UPDATE mob_battles SET castle_origin='labyrinth', mob_hp=hpn, mob_max=hpn,
        lab_stats=jsonb_build_object('name', CASE WHEN boss THEN 'Meşə Hökmdarı' ELSE (ARRAY['Skelet Döyüşçü','Canavar-Qurd','Meşə Ruhu'])[1 + abs(coalesce(_kind,0)) % 3] END,
          'kind', CASE WHEN boss THEN 3 ELSE abs(coalesce(_kind,0)) % 3 END, 'level', pr.level, 'defense', defn, 'damage_min', dm_min, 'damage_max', dm_max,
          'crit', least(round(s.crit * k), round(s.hp * 0.05))::int, 'dodge', round(s.dodge * k)::int, 'anti_crit', round(s.acrit * k)::int, 'anti_dodge', round(s.adodge * k)::int)
        WHERE id=b AND user_id=auth.uid();
      r.fight_idx := _idx; r.fight_battle := b;
    END IF;
  ELSIF _action='exit' THEN
    IF NOT r.boss_dead THEN RAISE EXCEPTION 'Əvvəlcə Meşə Hökmdarını məğlub edin.'; END IF;
    FOR reward IN SELECT value FROM jsonb_array_elements(r.pending) LOOP
      IF reward->>'type'='gold' THEN total_gold := total_gold + (reward->>'amount')::integer;
      ELSIF reward->>'type'='exp' THEN total_exp := total_exp + (reward->>'amount')::integer;
      ELSIF reward->>'type'='consumable' THEN
        INSERT INTO player_consumables(user_id,consumable_id,kind,price_paid) VALUES(auth.uid(),(reward->>'id')::uuid,reward->>'kind',0);
      END IF;
    END LOOP;
    IF total_gold > 0 THEN UPDATE profiles SET gold=gold+total_gold WHERE id=auth.uid(); END IF;
    IF total_exp > 0 THEN UPDATE profiles SET exp=exp+total_exp WHERE id=auth.uid(); PERFORM apply_level_up(auth.uid()); END IF;
    n := 3000 + floor(random()*3001)::int;
    UPDATE profiles SET gold=gold+n WHERE id=auth.uid();
    res := jsonb_build_object('finished', true, 'gold', n);
    SELECT * INTO it FROM game_items WHERE level=pr.level AND in_shop ORDER BY random() LIMIT 1;
    IF it.id IS NOT NULL THEN
      IF bag_item_count(auth.uid()) >= player_bag_capacity(auth.uid()) THEN res := res || jsonb_build_object('note', 'Çanta dolu olduğu üçün əşya verilmədi.');
      ELSE
        rar := CASE WHEN random() < 0.3 THEN 'green' ELSE 'blue' END;
        INSERT INTO player_items(user_id,item_id,price_paid,rarity,stats,finder_id) VALUES(auth.uid(),it.id,it.price_gold,rar,roll_item_stats(it,rar),auth.uid());
        res := res || jsonb_build_object('item', it.name, 'rarity', rar);
      END IF;
    END IF;
    IF random() < 0.10 THEN
      roll := random();
      SELECT id,name INTO pid,pname FROM game_consumables WHERE kind='stone' AND CASE WHEN roll < 0.6 THEN (name ILIKE 'ağ%' OR name ILIKE 'ag %') WHEN roll < 0.9 THEN name ILIKE 'sar%' ELSE name ILIKE 'qara%' END ORDER BY boost_pct LIMIT 1;
      IF pid IS NOT NULL THEN INSERT INTO player_consumables(user_id,consumable_id,kind,price_paid) VALUES(auth.uid(),pid,'stone',0); res := res || jsonb_build_object('stone', pname); END IF;
    END IF;
    summary := floor(elapsed/60)::int || ' dəq ' || (round(elapsed)::int % 60) || ' saniyəyə sona çatdı. Ümumi qazanc — Sandıqlar: ' || coalesce((SELECT string_agg(value, ', ') FROM jsonb_array_elements_text(r.loot)), 'yoxdur') || '; Çıxış: ' || n || ' Qızıl'
      || coalesce(', ' || (res->>'item') || ' (' || CASE res->>'rarity' WHEN 'green' THEN 'yaşıl' ELSE 'göy' END || ')', '')
      || coalesce(', ' || (res->>'stone'), '');
    INSERT INTO labyrinth_log(user_id,kind,body) VALUES(auth.uid(),'exit',summary);
    r.last_result := res || jsonb_build_object('chests', cardinality(r.chests), 'mobs', cardinality(r.mobs), 'seconds', round(elapsed)::int, 'loot', r.loot);
    r.map := NULL; r.fight_battle := NULL; r.fight_idx := NULL;
  ELSIF _action='leave' THEN
    r.last_result := jsonb_build_object('finished', false, 'chests', cardinality(r.chests), 'mobs', cardinality(r.mobs), 'seconds', round(elapsed)::int, 'loot', r.loot);
    INSERT INTO labyrinth_log(user_id,kind,body) VALUES(auth.uid(),'leave', floor(elapsed/60)::int || ' dəq ' || (round(elapsed)::int % 60) || ' san — sona çatmadı. Verilməyən sandıq qazancları: ' || coalesce((SELECT string_agg(value, ', ') FROM jsonb_array_elements_text(r.loot)), 'yoxdur'));
    r.map := NULL; r.fight_battle := NULL; r.fight_idx := NULL;
  END IF;

  UPDATE player_labyrinth SET day=r.day, entries=r.entries, map=r.map, started_at=r.started_at, chests=r.chests, mobs=r.mobs, boss_dead=r.boss_dead,
    fight_idx=r.fight_idx, fight_battle=r.fight_battle, pos=r.pos, dir=r.dir, last_chest_at=r.last_chest_at, loot=r.loot, pending=r.pending, last_result=r.last_result, used_secs=r.used_secs, tick_at=r.tick_at, stones=r.stones
    WHERE user_id=auth.uid();
  IF b IS NULL THEN SELECT id INTO b FROM mob_battles WHERE user_id=auth.uid() AND status='active' AND castle_origin='labyrinth' LIMIT 1; END IF;
  RETURN jsonb_build_object('open', true, 'entries', r.entries, 'max', 2, 'price', 100, 'message', msg, 'battle', b, 'last_result', r.last_result, 'now', clock_timestamp(),
    'live', coalesce((SELECT jsonb_agg(x) FROM (SELECT p.login, cardinality(l.chests) AS chests, greatest(0, 3600 - round(l.used_secs))::int AS "left", l.boss_dead
      FROM player_labyrinth l JOIN profiles p ON p.id=l.user_id WHERE l.map IS NOT NULL AND l.tick_at > clock_timestamp() - interval '2 minutes'
      ORDER BY cardinality(l.chests) DESC, l.used_secs LIMIT 5) x), '[]'::jsonb),
    'run', CASE WHEN r.map IS NULL THEN NULL ELSE jsonb_build_object('seed', mp.seed, 'started_at', r.started_at, 'left', greatest(0, 3600 - round(r.used_secs))::int, 'chests', to_jsonb(r.chests), 'mobs', to_jsonb(r.mobs),
      'boss_dead', r.boss_dead, 'pos', r.pos, 'dir', r.dir, 'loot', r.loot) END);
END $fn$;
REVOKE EXECUTE ON FUNCTION public.labyrinth_action(text,integer,integer,integer,integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.labyrinth_action(text,integer,integer,integer,integer) TO authenticated, service_role;