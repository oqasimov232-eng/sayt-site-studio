import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, describe, expect, it } from "vitest";

const db = new PGlite();
const uid = "10000000-0000-4000-8000-000000000001";
describe("Big Castle search rules", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE authenticated;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${uid}'::uuid $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY, level int);
      INSERT INTO profiles VALUES('${uid}',1);
      CREATE TABLE player_big_castle(user_id uuid PRIMARY KEY, x int DEFAULT 1, y int DEFAULT 1, chest int, encounter_mob uuid, message text);
      CREATE TABLE mob_battles(id uuid, user_id uuid, status text, castle_origin text);
      CREATE TABLE game_items(id uuid, level int, in_shop boolean, name text, price_gold int);
      CREATE TABLE game_mobs(id uuid, level int);
      CREATE TABLE game_consumables(id uuid, kind text, name text, boost_pct int);
      CREATE TABLE player_consumables(user_id uuid, consumable_id uuid, kind text);
      CREATE FUNCTION big_castle_tile(integer,integer) RETURNS text LANGUAGE sql AS $$ SELECT 'empty'::text $$;`);
    await db.exec(readFileSync("drizzle/migrations/0113_big_castle_fast_white_stone.sql", "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0146_big_castle_remove_water_search_cooldown.sql", "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0165_big_castle_30s_loot_visuals.sql", "utf8"));
  }, 30000);
  afterAll(async () => { await db.close(); });

  it("removes every blue water obstacle and opens its coordinate for movement", async () => {
    const result = await db.query<{ water: number; open: string }>(`SELECT
      (SELECT count(*)::int FROM generate_series(1,10) x,generate_series(1,12) y WHERE big_castle_tile(x,y)='11') AS water,
      big_castle_tile(9,10) AS open`);
    expect(result.rows[0]?.water).toBe(0);
    expect(result.rows[0]?.open).toBe("empty");
  });

  it("blocks the same obstacle for 30 seconds without extending the wait on retries", async () => {
    const tile = await db.query<{ x: number; y: number }>(`SELECT x,y FROM generate_series(1,10) x,generate_series(1,12) y WHERE big_castle_tile(x,y) NOT IN ('empty','12') LIMIT 1`);
    const spot = tile.rows[0];
    if (!spot) throw new Error("No obstacle available");
    await db.query(`INSERT INTO player_big_castle(user_id,x,y,search_times) VALUES($1,$2::int,$3::int,jsonb_build_object($2::int::text||':'||$3::int::text,clock_timestamp()))`, [uid,spot.x,spot.y]);
    const first = await db.query<{ seconds: number }>(`SELECT (castle_big_action('search')->>'wait_seconds')::int AS seconds`);
    expect(first.rows[0]?.seconds).toBe(30);
    await db.query(`UPDATE player_big_castle SET search_times=jsonb_build_object(x||':'||y,clock_timestamp()-interval '12 seconds') WHERE user_id=$1`,[uid]);
    const later = await db.query<{ seconds: number }>(`SELECT (castle_big_action('search')->>'wait_seconds')::int AS seconds`);
    expect(later.rows[0]?.seconds).toBe(18);
    const again = await db.query<{ seconds: number }>(`SELECT (castle_big_action('search')->>'wait_seconds')::int AS seconds`);
    expect(again.rows[0]?.seconds).toBe(18);
  });

  it("permits searching after 30 seconds and records a new timestamp", async () => {
    await db.query(`UPDATE player_big_castle SET search_times=jsonb_build_object(x||':'||y,clock_timestamp()-interval '30 seconds') WHERE user_id=$1`,[uid]);
    const result = await db.query<{ wait: string | null }>(`SELECT castle_big_action('search')->>'wait_seconds' AS wait`);
    expect(result.rows[0]?.wait).toBeNull();
    const saved = await db.query<{ fresh: boolean }>(`SELECT (search_times->>(x||':'||y))::timestamptz > clock_timestamp()-interval '1 second' AS fresh FROM player_big_castle WHERE user_id=$1`,[uid]);
    expect(saved.rows[0]?.fresh).toBe(true);
  });

  it("does not block another obstacle while the previous one is cooling down", async () => {
    await db.exec(`UPDATE player_big_castle SET search_times=jsonb_build_object('99:99',clock_timestamp())`);
    const result = await db.query<{ wait: string | null }>(`SELECT castle_big_action('search')->>'wait_seconds' AS wait`);
    expect(result.rows[0]?.wait).toBeNull();
  });
});