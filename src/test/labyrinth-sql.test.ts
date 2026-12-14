import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generateLabyrinth, labyrinthDistances } from "@/lib/labyrinth";

const db = new PGlite();
const MIGRATION = "drizzle/migrations/" + readdirSync("drizzle/migrations").find((f) => f.endsWith("labyrinth_castle.sql"));
const uid = "10000000-0000-4000-8000-000000000001";
const call = (action: string, idx: number | null = null) => db.query<{ s: { entries: number; run: { chests: number[]; mobs: number[]; boss_dead: boolean } | null; battle: string | null; last_result: { finished: boolean; gold?: number } | null; open: boolean } }>(`SELECT labyrinth_action($1,$2) AS s`, [action, idx]);
const profile = async () => (await db.query<{ gold: number; brilliant: number }>(`SELECT gold,brilliant FROM profiles`)).rows[0];

describe("Forest Labyrinth rules", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${uid}'::uuid $$;
      CREATE TABLE admins(on_duty boolean); INSERT INTO admins VALUES(true);
      CREATE FUNCTION has_role(uuid, text) RETURNS boolean LANGUAGE sql AS $$ SELECT on_duty FROM admins $$;
      CREATE FUNCTION assert_game_access() RETURNS void LANGUAGE sql AS $$ SELECT $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY, level int NOT NULL DEFAULT 5, exp int NOT NULL DEFAULT 0, gold int NOT NULL DEFAULT 0, brilliant int NOT NULL DEFAULT 150);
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
    await db.exec(readFileSync(MIGRATION, "utf8"));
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

  it("stays closed to everyone except an administrator", async () => {
    await db.exec(`UPDATE admins SET on_duty=false`);
    expect((await call("read")).rows[0]?.s.open).toBe(false);
    await expect(call("enter")).rejects.toThrow("Labirint hələ açılmayıb.");
    await db.exec(`UPDATE admins SET on_duty=true`);
  });

  it("lets the first entry of the day in for free", async () => {
    const s = (await call("enter")).rows[0]?.s;
    expect(s?.entries).toBe(1);
    expect(s?.run).not.toBeNull();
    expect((await profile())?.brilliant).toBe(150);
  });

  it("refuses a chest before the walk to it could be finished, then opens it once", async () => {
    await expect(call("chest", 0)).rejects.toThrow("Sandıq hələ açılmır");
    await db.exec(`UPDATE player_labyrinth SET started_at=now()-interval '1 hour'`);
    const before = await profile();
    const s = (await call("chest", 0)).rows[0]?.s;
    expect(s?.run?.chests).toEqual([0]);
    expect((await profile())?.gold ?? 0).toBeGreaterThanOrEqual(before?.gold ?? 0);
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
    const before = (await profile())?.gold ?? 0;
    const s = (await call("exit")).rows[0]?.s;
    expect(s?.run).toBeNull();
    expect(s?.last_result?.finished).toBe(true);
    const paid = ((await profile())?.gold ?? 0) - before;
    expect(paid).toBe(s?.last_result?.gold);
    expect(paid).toBeGreaterThanOrEqual(3000);
    expect(paid).toBeLessThanOrEqual(6000);
    expect((await db.query(`SELECT 1 FROM player_items`)).rows).toHaveLength(1);
  });

  it("charges 100 Brilliant for the second entry and refuses a third that day", async () => {
    const s = (await call("enter")).rows[0]?.s;
    expect(s?.entries).toBe(2);
    expect((await profile())?.brilliant).toBe(50);
    await call("leave");
    await expect(call("enter")).rejects.toThrow("Bu gün Labirintə 2 dəfə girmisiniz");
    expect((await profile())?.brilliant).toBe(50);
  });

  it("refuses a paid entry without enough Brilliant and resets the count on a new day", async () => {
    await db.exec(`UPDATE player_labyrinth SET day=day-1`);
    expect((await call("enter")).rows[0]?.s.entries).toBe(1);
    await call("leave");
    await expect(call("enter")).rejects.toThrow("İkinci giriş üçün 100 Brilliant lazımdır.");
  });
});
