-- Forest Labyrinth: map facts for timing checks, per-player run state and one caller-locked action.
CREATE TABLE public.labyrinth_maps(
  id smallint PRIMARY KEY, seed integer NOT NULL, mob_count smallint NOT NULL,
  exit_dist integer NOT NULL, chest_dists integer[] NOT NULL);
GRANT ALL ON public.labyrinth_maps TO service_role;
ALTER TABLE public.labyrinth_maps ENABLE ROW LEVEL SECURITY;
INSERT INTO public.labyrinth_maps(id,seed,mob_count,exit_dist,chest_dists) VALUES
 (1,20261214,38,142,'{62,88,56,100,118,40,40,28,112,36,140,104,98,106,76,116,42,126,130,114}'),
 (2,71840233,39,226,'{168,168,148,100,98,94,34,164,138,166,118,112,170,144,106,76,116,94,208,168}'),
 (3,40577119,40,324,'{250,38,34,294,108,302,234,186,274,284,320,230,256,222,216,266,304,260,264,300}'),
 (4,96203581,33,298,'{248,240,274,258,254,64,230,240,262,274,204,276,178,276,54,246,188,268,240,176}'),
 (5,15830427,32,188,'{142,134,96,114,142,142,148,84,152,136,160,148,118,104,130,80,126,116,146,164}');

CREATE TABLE public.player_labyrinth(
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  day date NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Baku')::date),
  entries smallint NOT NULL DEFAULT 0,
  map smallint, started_at timestamptz,
  chests integer[] NOT NULL DEFAULT '{}', mobs integer[] NOT NULL DEFAULT '{}',
  boss_dead boolean NOT NULL DEFAULT false,
  fight_idx integer, fight_battle uuid, pos integer, dir smallint, last_chest_at timestamptz,
  loot jsonb NOT NULL DEFAULT '[]', last_result jsonb);
GRANT SELECT ON public.player_labyrinth TO authenticated;
GRANT ALL ON public.player_labyrinth TO service_role;
ALTER TABLE public.player_labyrinth ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read their own labyrinth" ON public.player_labyrinth FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE FUNCTION public.labyrinth_action(_action text, _idx integer DEFAULT NULL, _pos integer DEFAULT NULL, _dir integer DEFAULT NULL, _kind integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE r public.player_labyrinth; mp public.labyrinth_maps; pr public.profiles; today date := (now() AT TIME ZONE 'Asia/Baku')::date;
  st text; b uuid; roll double precision; msg text; pid uuid; pname text; n integer; s record; it public.game_items; rar text; mobid uuid;
  net integer; dm_min integer; dm_max integer; defn integer; hpn integer; k numeric; boss boolean; elapsed numeric := 0; res jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
  IF _action IS NULL OR _action NOT IN ('read','enter','chest','fight','exit','leave') THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
  -- Closed to everyone but administrators until the owner opens it.
  IF NOT public.has_role(auth.uid(),'admin') THEN
    IF _action='read' THEN RETURN jsonb_build_object('open',false); END IF;
    RAISE EXCEPTION 'Labirint hələ açılmayıb.';
  END IF;
  IF _action <> 'read' THEN PERFORM public.assert_game_access(); END IF;
  SELECT * INTO pr FROM profiles WHERE id=auth.uid() FOR UPDATE;
  INSERT INTO player_labyrinth(user_id) VALUES(auth.uid()) ON CONFLICT DO NOTHING;
  SELECT * INTO r FROM player_labyrinth WHERE user_id=auth.uid() FOR UPDATE;
  IF r.day <> today THEN r.day := today; r.entries := 0; END IF;
  -- A finished fight is settled here: only a recorded victory removes the creature.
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
    elapsed := extract(epoch FROM clock_timestamp()-r.started_at);
    IF _pos IS NOT NULL AND _pos BETWEEN 0 AND 2600 THEN r.pos := _pos; r.dir := (((coalesce(_dir,0) % 4) + 4) % 4)::smallint; END IF;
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
      r.pos := NULL; r.dir := NULL; r.last_chest_at := NULL; r.loot := '[]'; r.last_result := NULL;
      r.fight_battle := NULL; r.fight_idx := NULL; r.entries := r.entries + 1;
    END IF;
  ELSIF _action='chest' THEN
    IF _idx IS NULL OR _idx < 0 OR _idx >= cardinality(mp.chest_dists) THEN RAISE EXCEPTION 'Sandıq tapılmadı.'; END IF;
    IF _idx = ANY(r.chests) THEN RAISE EXCEPTION 'Bu sandıq artıq açılıb.'; END IF;
    -- Nobody can walk to a chest faster than its distance from the entrance, or open two at once.
    IF elapsed < mp.chest_dists[_idx+1] * 0.3 OR (r.last_chest_at IS NOT NULL AND clock_timestamp() - r.last_chest_at < interval '3 seconds') THEN
      RAISE EXCEPTION 'Sandıq hələ açılmır, bir az sonra yenidən cəhd edin.';
    END IF;
    roll := random();
    IF roll < 0.045 THEN
      SELECT id,name INTO pid,pname FROM game_consumables WHERE kind='stone' AND CASE WHEN roll < 0.03 THEN (name ILIKE 'ağ%' OR name ILIKE 'ag %') WHEN roll < 0.04 THEN name ILIKE 'sar%' ELSE name ILIKE 'qara%' END ORDER BY boost_pct LIMIT 1;
      IF pid IS NOT NULL THEN INSERT INTO player_consumables(user_id,consumable_id,kind,price_paid) VALUES(auth.uid(),pid,'stone',0); msg := pname; END IF;
    ELSIF roll < 0.17 THEN
      SELECT id,name INTO pid,pname FROM game_consumables WHERE kind='potion' AND potion_stat='heal' AND boost_pct=20 ORDER BY created_at LIMIT 1;
      IF pid IS NOT NULL THEN INSERT INTO player_consumables(user_id,consumable_id,kind,price_paid) VALUES(auth.uid(),pid,'potion',0); msg := pname; END IF;
    ELSIF roll < 0.40 THEN
      n := 20 + floor(random()*41)::int;
      UPDATE profiles SET exp=exp+n WHERE id=auth.uid();
      PERFORM apply_level_up(auth.uid());
      msg := n || ' təcrübə';
    END IF;
    IF msg IS NULL THEN
      n := 150 + floor(random()*351)::int;
      UPDATE profiles SET gold=gold+n WHERE id=auth.uid();
      msg := n || ' Qızıl';
    END IF;
    r.chests := r.chests || _idx; r.last_chest_at := clock_timestamp(); r.loot := r.loot || to_jsonb(msg);
    msg := 'Sandıq açıldı! Siz qazandınız: ' || msg;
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
      -- Creatures mirror the caller: 78% for wanderers, 100% for the boss, bounded so no fight stalls or ends in one blow.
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
    r.last_result := res || jsonb_build_object('chests', cardinality(r.chests), 'mobs', cardinality(r.mobs), 'seconds', round(elapsed)::int, 'loot', r.loot);
    r.map := NULL; r.fight_battle := NULL; r.fight_idx := NULL;
  ELSIF _action='leave' THEN
    r.last_result := jsonb_build_object('finished', false, 'chests', cardinality(r.chests), 'mobs', cardinality(r.mobs), 'seconds', round(elapsed)::int, 'loot', r.loot);
    r.map := NULL; r.fight_battle := NULL; r.fight_idx := NULL;
  END IF;

  UPDATE player_labyrinth SET day=r.day, entries=r.entries, map=r.map, started_at=r.started_at, chests=r.chests, mobs=r.mobs, boss_dead=r.boss_dead,
    fight_idx=r.fight_idx, fight_battle=r.fight_battle, pos=r.pos, dir=r.dir, last_chest_at=r.last_chest_at, loot=r.loot, last_result=r.last_result
    WHERE user_id=auth.uid();
  IF b IS NULL THEN SELECT id INTO b FROM mob_battles WHERE user_id=auth.uid() AND status='active' AND castle_origin='labyrinth' LIMIT 1; END IF;
  RETURN jsonb_build_object('open', true, 'entries', r.entries, 'max', 2, 'price', 100, 'message', msg, 'battle', b, 'last_result', r.last_result,
    'run', CASE WHEN r.map IS NULL THEN NULL ELSE jsonb_build_object('seed', mp.seed, 'started_at', r.started_at, 'chests', to_jsonb(r.chests), 'mobs', to_jsonb(r.mobs),
      'boss_dead', r.boss_dead, 'pos', r.pos, 'dir', r.dir, 'loot', r.loot) END);
END $fn$;
REVOKE EXECUTE ON FUNCTION public.labyrinth_action(text,integer,integer,integer,integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.labyrinth_action(text,integer,integer,integer,integer) TO authenticated, service_role;
