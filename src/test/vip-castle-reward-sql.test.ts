import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const db = new PGlite();
const uid = "10000000-0000-4000-8000-000000000001";
describe("VIP Castle final-level rewards", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${uid}'::uuid $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY, login text, level integer, exp integer, gold integer, wins integer, vip_until timestamptz);
      CREATE TABLE system_messages(user_id uuid, body text);
      CREATE TABLE game_items(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, level integer, in_shop boolean DEFAULT true, price_gold integer DEFAULT 100);
      CREATE TABLE vip_castle_runs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, level integer, item_count integer, started_at timestamptz DEFAULT now(), finishes_at timestamptz DEFAULT now(), next_entry_at timestamptz DEFAULT now()+interval '24 hours', claimed_at timestamptz, reward_items jsonb DEFAULT '[]');
      CREATE TABLE player_items(id uuid DEFAULT gen_random_uuid(), user_id uuid, item_id uuid, price_paid integer, rarity text, stats jsonb, finder_id uuid, vip_castle_run_id uuid);
      CREATE FUNCTION roll_item_stats(game_items,text) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;`);
    await db.exec(readFileSync("drizzle/migrations/0017_confirmed_cumulative_level_targets.sql", "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0018_level_up_message.sql", "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0075_vip_castle_final_level_rewards.sql", "utf8"));
  }, 30000);
  beforeEach(async () => {
    await db.exec(`TRUNCATE player_items, vip_castle_runs, game_items, profiles, system_messages;
      INSERT INTO profiles VALUES('${uid}','Test',5,12768,100,0,now()+interval '1 day');
      INSERT INTO game_items(name,level) VALUES('Level 4',4),('Level 5',5),('Level 6',6);
      INSERT INTO vip_castle_runs(user_id,level,item_count) VALUES('${uid}',4,12);`);
  });
  afterAll(async () => { await db.close(); });
  it("gives all 12 items at level 6 after 12768 + 16000 EXP, not entry level 4 or pre-claim level 5", async () => {
    await db.exec("SELECT vip_castle_action('claim')");
    const profile = await db.query("SELECT level,exp,gold,wins FROM profiles");
    expect(profile.rows[0]).toEqual({ level: 6, exp: 28768, gold: 5100, wins: 450 });
    const items = await db.query("SELECT count(*)::int AS count,min(g.level) AS min,max(g.level) AS max FROM player_items i JOIN game_items g ON g.id=i.item_id");
    expect(items.rows[0]).toEqual({ count: 12, min: 6, max: 6 });
  });
  it("uses final level even when the reward crosses several levels", async () => {
    await db.exec("UPDATE profiles SET level=1,exp=0; SELECT vip_castle_action('claim')");
    const items = await db.query("SELECT DISTINCT g.level FROM player_items i JOIN game_items g ON g.id=i.item_id");
    expect(items.rows).toEqual([{ level: 5 }]);
  });
  it("does not award EXP or items twice", async () => {
    await db.exec("SELECT vip_castle_action('claim')");
    await expect(db.exec("SELECT vip_castle_action('claim')")).rejects.toThrow("Mükafat artıq götürülüb");
    const result = await db.query("SELECT exp,(SELECT count(*)::int FROM player_items) AS items FROM profiles");
    expect(result.rows[0]).toEqual({ exp: 28768, items: 12 });
  });
  it("rolls back all rewards if the final-level catalog is missing", async () => {
    await db.exec("DELETE FROM game_items WHERE level=6");
    await expect(db.exec("SELECT vip_castle_action('claim')")).rejects.toThrow("Səviyyənizə uyğun əşyalar kataloqda yoxdur");
    const result = await db.query("SELECT level,exp,gold,(SELECT count(*)::int FROM player_items) AS items,(SELECT claimed_at FROM vip_castle_runs) AS claimed FROM profiles");
    expect(result.rows[0]).toEqual({ level: 5, exp: 12768, gold: 100, items: 0, claimed: null });
  });
});