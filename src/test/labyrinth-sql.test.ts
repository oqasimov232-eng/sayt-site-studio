import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generateLabyrinth, labyrinthDistances } from "@/lib/labyrinth";

const db = new PGlite();
const MIGRATIONS = readdirSync("drizzle/migrations").filter((f) => f.endsWith("labyrinth_castle.sql") || f.endsWith("labyrinth_open_timer_log.sql") || f.endsWith("labyrinth_walk_time_stone_cap_live.sql") || f.endsWith("labyrinth_exit_only_loot_summary.sql")).sort().map((f) => "drizzle/migrations/" + f);
const uid = "10000000-0000-4000-8000-000000000001";
const call = (action: string, idx: number | null = null) => db.query<{ s: { entries: number; run: { chests: number[]; mobs: number[]; boss_dead: boolean; left: number } | null; live: { login: string; chests: number; left: number }[]; battle: string | null; last_result: { finished: boolean; timeout?: boolean; gold?: number } | null; message: string | null; open: boolean } }>(`SELECT labyrinth_action($1,$2) AS s`, [action, idx]);
const profile = async () => (await db.query<{ gold: number; brilliant: number; exp: number }>(`SELECT gold,brilliant,exp FROM profiles`)).rows[0];

describe("Forest Labyrinth rules", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${uid}'::uuid $$;
      CREATE TABLE admins(on_duty boolean); INSERT INTO admins VALUES(true);
      CREATE FUNCTION has_role(uuid, text) RETURNS boolean LANGUAGE sql AS $$ SELECT on_duty FROM admins $$;
      CREATE FUNCTION assert_game_access() RETURNS void LANGUAGE sql AS $$ SELECT $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY, login text NOT NULL DEFAULT 'Sınaq', level int NOT NULL DEFAULT 5, exp int NOT NULL DEFAULT 0, gold int NOT NULL DEFAULT 0, brilliant int NOT NULL DEFAULT 150);
      INSERT INTO profiles(id) VALUES('${uid}');
      CREATE FUNCTION apply_level_up(uuid) RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;
      CREATE TABLE game_mobs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), level int); INSERT INTO game_mobs(level) VALUES(5);
      CREATE TABLE mob_battles(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, mob_id uuid, status text DEFAULT 'active', mob_hp int, mob_max int, castle_origin text, lab_stats jsonb);
      CREATE FUNCTION start_mob_battle(_mob uuid, _any boolean) RETURNS uuid LANGUAGE sql AS $$ INSERT INTO mob_battles(user_id,mob_id,mob_hp,mob_max) VALUES(auth.uid(),_mob,10,10) RETURNING id $$;
      CREATE FUNCTION player_battle_stats(_uid uuid, OUT dmin int, OUT dmax int, OUT hp int, OUT def int, OUT crit int, OUT acrit int, OUT dodge int, OUT adodge int) LANGUAGE sql AS $$ SELECT 100,140,1000,60,30,30,20,20 $$;
      CREATE TABLE game_consumables(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text, name text, boost_pct int, potion_stat text, created_at timestamptz DEFAULT now());
      CREATE TABLE player_consumables(user_id uuid, consumable_id uuid, kind text, price_paid int);
      CREATE TABLE game_items(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), level int, in_shop boolean, name text, price_gold int);
      INSERT INTO game_items(level,in_shop,name,price_gold) VALUES(5,true,'Qılınc',100);
      CREATE TABLE player_items(user_id uuid, item_id uuid, price_paid int, rarity text, stats jsonb, finder_id uuid);
      CREATE FUNCTION roll_item_stats(game_items, text) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
      CREATE FUNCTION bag_item_count(uuid) RETURNS int LANGUAGE sql AS $$ SELECT 0 $$;
      CREATE FUNCTION player_bag_capacity(uuid) RETURNS int LANGUAGE sql AS $$ SELECT 24 $$;`);
    for (const file of MIGRATIONS) await db.exec(readFileSync(file, "utf8"));
  }, 30000);
  afterAll(async () => { await db.close(); });

  it("stores the same chest and exit distances the browser map produces", async () => {
    const maps = await db.query<{ seed: number; mob_count: number; exit_dist: number; chest_dists: number[] }>(`SELECT seed,mob_count,exit_dist,chest_dists FROM labyrinth_maps ORDER BY id`);
    expect(maps.rows).toHaveLength(5);
    for (const row of maps.rows) {
      const lab = generateLabyrinth(row.seed), dist = labyrinthDistances(lab.grid, lab.size, lab.start);
      expect(row.chest_dists).toEqual(lab.chests.map(c => dist[c]));
      expect(row.exit_dist).toBe(dist[lab.exit]);
      expect(row.mob_count).toBe(lab.mobs.length);
    }
  });

  it("is open to an ordinary player, while the prize journal stays administrator-only", async () => {
    await db.exec(`UPDATE admins SET on_duty=false`);
    expect((await call("read")).rows[0]?.s.open).toBe(true);
    await expect(db.query(`SELECT admin_labyrinth_log(0)`)).rejects.toThrow("yalnız administrator");
  });

  it("lets the first entry of the day in for free", async () => {
    const s = (await call("enter")).rows[0]?.s;
    expect(s?.entries).toBe(1);
    expect(s?.run).not.toBeNull();
    expect((await profile())?.brilliant).toBe(150);
  });

  it("shows a chest prize without crediting it or logging it before the exit", async () => {
    await expect(call("chest", 0)).rejects.toThrow("Sandıq hələ açılmır");
    await db.exec(`UPDATE player_labyrinth SET used_secs=3000`);
    const before = await profile();
    const s = (await call("chest", 0)).rows[0]?.s;
    expect(s?.run?.chests).toEqual([0]);
    expect(s?.message).toContain("Mükafat yalnız Labirintdən çıxanda veriləcək");
    expect(await profile()).toEqual(before);
    expect((await db.query(`SELECT 1 FROM labyrinth_log`)).rows).toHaveLength(0);
    expect((await db.query<{ pending: unknown[] }>(`SELECT pending FROM player_labyrinth`)).rows[0]?.pending).toHaveLength(1);
    await expect(call("chest", 0)).rejects.toThrow("Bu sandıq artıq açılıb.");
    await expect(call("chest", 1)).rejects.toThrow("Sandıq hələ açılmır");
  });

  it("removes a creature only after a recorded victory", async () => {
    const fight = (await call("fight", 3)).rows[0]?.s;
    expect(fight?.battle).toBeTruthy();
    const stats = await db.query<{ castle_origin: string; lab_stats: { damage_min: number; defense: number } }>(`SELECT castle_origin,lab_stats FROM mob_battles`);
    expect(stats.rows[0]?.castle_origin).toBe("labyrinth");
    expect(stats.rows[0]?.lab_stats.defense).toBe(45);
    await db.exec(`UPDATE mob_battles SET status='lost'`);
    expect((await call("read")).rows[0]?.s.run?.mobs).toEqual([]);
    await call("fight", 3);
    await db.exec(`UPDATE mob_battles SET status='won' WHERE status='active'`);
    expect((await call("read")).rows[0]?.s.run?.mobs).toEqual([3]);
    await expect(call("fight", 3)).rejects.toThrow("Bu rəqib artıq məğlub edilib.");
  });

  it("opens the exit only after the forest king falls and pays 3000-6000 gold", async () => {
    await expect(call("exit")).rejects.toThrow("Əvvəlcə Meşə Hökmdarını məğlub edin.");
    await call("fight", -1);
    await db.exec(`UPDATE mob_battles SET status='won' WHERE status='active'`);
    const before = await profile();
    const pending = (await db.query<{ pending: { type: string; amount?: number }[] }>(`SELECT pending FROM player_labyrinth`)).rows[0]?.pending ?? [];
    const chestGold = pending.filter(x => x.type === "gold").reduce((sum, x) => sum + (x.amount ?? 0), 0);
    const chestExp = pending.filter(x => x.type === "exp").reduce((sum, x) => sum + (x.amount ?? 0), 0);
    const s = (await call("exit")).rows[0]?.s;
    expect(s?.run).toBeNull();
    expect(s?.last_result?.finished).toBe(true);
    const after = await profile();
    const exitGold = s?.last_result?.gold ?? 0;
    expect((after?.gold ?? 0) - (before?.gold ?? 0)).toBe(exitGold + chestGold);
    expect((after?.exp ?? 0) - (before?.exp ?? 0)).toBe(chestExp);
    expect(exitGold).toBeGreaterThanOrEqual(3000);
    expect(exitGold).toBeLessThanOrEqual(6000);
    expect((await db.query(`SELECT 1 FROM player_items`)).rows).toHaveLength(1);
    await db.exec(`UPDATE admins SET on_duty=true`);
    const log = (await db.query<{ j: { total: number; rows: { kind: string; login: string; body: string }[] } }>(`SELECT admin_labyrinth_log(0) AS j`)).rows[0]?.j;
    expect(log?.total).toBe(1);
    expect(log?.rows[0]).toMatchObject({ kind: "exit", login: "Sınaq" });
    expect(log?.rows[0]?.body).toContain("sona çatdı. Ümumi qazanc");
    expect(log?.rows[0]?.body).toContain(`${exitGold} Qızıl`);
    await db.exec(`UPDATE admins SET on_duty=false`);
  });

  it("burns pending chest prizes on an early exit and refuses a third entry that day", async () => {
    const s = (await call("enter")).rows[0]?.s;
    expect(s?.entries).toBe(2);
    expect((await profile())?.brilliant).toBe(50);
    await db.exec(`UPDATE player_labyrinth SET used_secs=3000`);
    await call("chest", 0);
    const before = await profile();
    const left = (await call("leave")).rows[0]?.s;
    expect(left?.last_result?.finished).toBe(false);
    expect(await profile()).toEqual(before);
    await expect(call("enter")).rejects.toThrow("Bu gün Labirintə 2 dəfə girmisiniz");
    expect((await profile())?.brilliant).toBe(50);
  });

  it("refuses a paid entry without enough Brilliant and resets the count on a new day", async () => {
    await db.exec(`UPDATE player_labyrinth SET day=day-1`);
    expect((await call("enter")).rows[0]?.s.entries).toBe(1);
    await call("leave");
    await expect(call("enter")).rejects.toThrow("İkinci giriş üçün 100 Brilliant lazımdır.");
  });

  it("closes a walk after one hour without paying anything more", async () => {
    await db.exec(`UPDATE player_labyrinth SET day=day-1; UPDATE profiles SET brilliant=0`);
    expect((await call("enter")).rows[0]?.s.run?.left).toBe(3600);
    await db.exec(`UPDATE player_labyrinth SET used_secs=3660`);
    const before = await profile(), logged = (await db.query(`SELECT 1 FROM labyrinth_log`)).rows.length;
    const s = (await call("chest", 0)).rows[0]?.s;
    expect(s?.run).toBeNull();
    expect(s?.message).toBe("Vaxt bitdi: Labirint bağlandı, sandıq qazancları verilmədi.");
    expect(s?.last_result).toMatchObject({ finished: false, timeout: true });
    expect(await profile()).toEqual(before);
    expect((await db.query(`SELECT 1 FROM labyrinth_log`)).rows).toHaveLength(logged + 1);
    await expect(call("exit")).rejects.toThrow("Əvvəlcə Labirintə daxil olun.");
  });

  it("spends walking time only between close reports from the walk page", async () => {
    await db.exec(`UPDATE player_labyrinth SET day=day-1`);
    await call("enter");
    await db.exec(`UPDATE player_labyrinth SET tick_at=now()-interval '20 seconds'`);
    expect((await call("read")).rows[0]?.s.run?.left).toBe(3600);
    await db.exec(`UPDATE player_labyrinth SET tick_at=now()-interval '20 seconds'`);
    const walked = (await call("tick")).rows[0]?.s;
    expect(walked?.run?.left).toBe(3580);
    expect(walked?.live).toEqual([{ login: "Sınaq", chests: 0, left: 3580, boss_dead: false }]);
    await db.exec(`UPDATE player_labyrinth SET tick_at=now()-interval '40 minutes'`);
    expect((await call("tick")).rows[0]?.s.run?.left).toBe(3580);
  });

  it("gives at most one stone from the chests of a single walk", async () => {
    await db.exec(`INSERT INTO game_consumables(kind,name,boost_pct) VALUES('stone','Ağ Almaz',5),('stone','Sarı Almaz',8),('stone','Qara Almaz',10); UPDATE player_labyrinth SET used_secs=3000`);
    for (let round = 0; round < 10; round++) {
      await db.exec(`UPDATE player_labyrinth SET chests='{}'`);
      for (let idx = 0; idx < 20; idx++) {
        await db.exec(`UPDATE player_labyrinth SET last_chest_at=NULL, tick_at=NULL`);
        await call("chest", idx);
      }
    }
    expect((await db.query(`SELECT 1 FROM player_consumables WHERE kind='stone'`)).rows).toHaveLength(0);
    expect((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM player_labyrinth, jsonb_array_elements(pending) WHERE value->>'type'='consumable' AND value->>'kind'='stone'`)).rows[0]?.n).toBe(1);
  }, 60000);
});
