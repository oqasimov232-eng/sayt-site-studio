import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, describe, expect, it } from "vitest";

const db = new PGlite();
const slots = ["helmet", "armor", "sword", "amulet", "ring", "belt", "gloves", "boots"];

describe("Signup starter equipment SQL in isolated PostgreSQL", () => {
  beforeAll(async () => {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated;
      CREATE TABLE profiles(id uuid PRIMARY KEY, level integer DEFAULT 1, gold integer DEFAULT 100);
      CREATE TABLE game_items(id uuid PRIMARY KEY, slot text, level integer, in_shop boolean, price_gold integer);
      CREATE TABLE player_items(user_id uuid REFERENCES profiles(id), item_id uuid REFERENCES game_items(id),
        equipped boolean DEFAULT false, bound_to uuid, price_paid integer, rarity text);
    `);
    for (const [index, slot] of slots.entries()) {
      await db.query("INSERT INTO game_items VALUES ($1,$2,1,true,30)", [`00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`, slot]);
    }
    await db.exec(`INSERT INTO game_items VALUES
      ('00000000-0000-4000-8000-000000000009','sword',1,true,35),
      ('00000000-0000-4000-8000-000000000010','armor',2,true,1),
      ('00000000-0000-4000-8000-000000000011','helmet',1,false,1);`);
    await db.exec(readFileSync("drizzle/migrations/0065_signup_equipped_starter_set.sql", "utf8"));
  }, 30000);
  afterAll(async () => { await db.close(); });

  it("gives each future level-one profile all eight equipped level-one slots", async () => {
    for (const uid of ["10000000-0000-4000-8000-000000000001", "10000000-0000-4000-8000-000000000002"]) {
      await db.query("INSERT INTO profiles(id) VALUES ($1)", [uid]);
      const { rows } = await db.query<{ slot: string; level: number; equipped: boolean; bound_to: string }>(
        "SELECT g.slot,g.level,p.equipped,p.bound_to FROM player_items p JOIN game_items g ON g.id=p.item_id WHERE user_id=$1", [uid]);
      expect(rows).toHaveLength(8);
      expect(rows.map(r => r.slot).sort()).toEqual([...slots].sort());
      expect(rows.every(r => r.level === 1 && r.equipped && r.bound_to === uid)).toBe(true);
    }
  });

  it("does not grant another set when an existing profile changes", async () => {
    await db.exec("UPDATE profiles SET gold=101 WHERE id='10000000-0000-4000-8000-000000000001'");
    const { rows } = await db.query<{ count: number }>("SELECT count(*)::int AS count FROM player_items WHERE user_id='10000000-0000-4000-8000-000000000001'");
    expect(rows[0]?.count).toBe(8);
  });

  it("does not give higher-level profiles the level-one starter set", async () => {
    await db.exec("INSERT INTO profiles(id,level) VALUES ('10000000-0000-4000-8000-000000000003',2)");
    const { rows } = await db.query<{ count: number }>("SELECT count(*)::int AS count FROM player_items WHERE user_id='10000000-0000-4000-8000-000000000003'");
    expect(rows[0]?.count).toBe(0);
  });
});