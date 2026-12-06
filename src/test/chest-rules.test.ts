import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CHEST_TAPS, chestReward, chestTap } from "@/lib/chest-rules";
import { dragonBoxContents } from "@/lib/dragon-rules";

describe("chest opening", () => {
  it("opens only on the third tap", () => {
    expect(CHEST_TAPS).toBe(3);
    expect(chestTap(0)).toEqual({ taps: 1, open: false });
    expect(chestTap(1)).toEqual({ taps: 2, open: false });
    expect(chestTap(2)).toEqual({ taps: 3, open: true });
    expect(chestTap(3).open).toBe(false);
  });
  it("reads the reward name from the server answer", () => expect(chestReward("Göy Almaz çantanıza göndərildi.")).toBe("Göy Almaz"));
  it("keeps potions in Dragon Castle's last box", () => expect(dragonBoxContents[4]).toContain("məcun"));
});

describe("Royal Castle 70000 box in PostgreSQL", () => {
  it("gives only Yaşıl, Qara or Göy Almaz and never a potion", async () => {
    const db = new PGlite(); const u = "20000000-0000-4000-8000-000000000001";
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${u}'::uuid $$;
      CREATE FUNCTION assert_game_access() RETURNS void LANGUAGE sql AS $$ SELECT $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY, level integer);
      CREATE TABLE arena_tournaments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), champion uuid, day date);
      CREATE TABLE arena_tournament_rewards(tournament_id uuid, user_id uuid, box integer, reward_name text);
      CREATE TABLE game_items(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, level integer, price_gold integer);
      CREATE TABLE game_consumables(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text, name text, boost_pct integer, potion_stat text);
      CREATE TABLE player_items(user_id uuid, item_id uuid, rarity text, stats jsonb, finder_id uuid, price_paid integer);
      CREATE TABLE player_consumables(user_id uuid, consumable_id uuid, kind text);
      CREATE FUNCTION roll_item_stats(game_items, text) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
      INSERT INTO profiles VALUES('${u}', 5); INSERT INTO game_items(name,level,price_gold) VALUES('Qılınc',5,10);
      INSERT INTO game_consumables(kind,name,boost_pct,potion_stat) VALUES('stone','Ag Almaz',5,NULL),('stone','Sari Almaz',8,NULL),('stone','Qara Almaz',10,NULL),('stone','Yaşıl Almaz',10,NULL),('stone','Göy Almaz',15,NULL),('potion','Zerbe Mecunu 40%',40,'damage'),('potion','Can Mecunu 40%',40,'hp');
      INSERT INTO arena_tournaments(champion,day) SELECT '${u}', current_date + 1 - i FROM generate_series(1,6) i;`);
    await db.exec(readFileSync("drizzle/migrations/0186_arena_box_three_stones.sql", "utf8"));
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      await db.exec("DELETE FROM arena_tournament_rewards");
      const { rows } = await db.query<{ m: { message: string } }>("SELECT arena_tour_box(5) AS m");
      seen.add(chestReward(rows[0]?.m.message));
    }
    expect([...seen].sort()).toEqual(["Göy Almaz", "Qara Almaz", "Yaşıl Almaz"]);
    await db.close();
  }, 30000);
});
