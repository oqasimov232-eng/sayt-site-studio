import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { beforeAll, afterAll, describe, expect, it } from "vitest";

const db = new PGlite();
const user = "10000000-0000-4000-8000-000000000001";
const dir = "drizzle/migrations/";
describe("coordinate quest reward on arrival", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${user}'::uuid $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY,level integer,gold integer NOT NULL DEFAULT 0,exp integer NOT NULL DEFAULT 0,login text);
      CREATE TABLE game_mobs(id uuid PRIMARY KEY,level integer);
      CREATE TABLE mob_battles(id uuid PRIMARY KEY,user_id uuid,status text,completed_at timestamptz);
      CREATE FUNCTION assert_game_access() RETURNS void LANGUAGE plpgsql AS $$ BEGIN END $$;
      CREATE FUNCTION apply_level_up(uuid) RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;
      CREATE FUNCTION start_mob_battle(uuid) RETURNS uuid LANGUAGE sql AS $$ SELECT NULL::uuid $$;`);
    await db.exec(readFileSync(dir + "0039_castle_of_light.sql", "utf8").replace("BEGIN\n IF auth.uid()", "BEGIN PERFORM public.assert_game_access();\n IF auth.uid()"));
    await db.exec(readFileSync(dir + "0156_light_castle_above_900.sql", "utf8"));
    await db.exec(readFileSync(dir + "0058_daily_quests.sql", "utf8"));
    await db.exec(readFileSync(dir + "0193_daily_quest_coord_reward.sql", "utf8"));
    await db.exec(readFileSync(dir + "0195_daily_quest_single_coord.sql", "utf8"));
    const rewardMigration = readdirSync(dir).find(f => f.endsWith("_daily_quest_mobs_10000.sql"));
    if (!rewardMigration) throw new Error("Mob mükafat miqrasiyası tapılmadı");
    await db.exec(readFileSync(dir + rewardMigration, "utf8"));
    await db.exec(readFileSync(dir + "0197_daily_quest_coord_9000.sql", "utf8"));
    await db.exec(`INSERT INTO profiles(id,level) VALUES('${user}',5); INSERT INTO game_mobs VALUES('20000000-0000-4000-8000-000000000001',5);
      INSERT INTO player_castles(user_id,coordinate) VALUES('${user}',245);`);
  }, 30000);
  afterAll(async () => db.close());
  const step = async (dir: "forward" | "back") => (await db.query<{ s: { coordinate: number; quest?: { quest: string; gold: number }[] } }>(`SELECT castle_light_action('${dir}') AS s`)).rows[0]?.s ?? (() => { throw new Error("Hərəkət nəticəsi tapılmadı"); })();
  const gold = async () => (await db.query<{ gold: number }>("SELECT gold FROM profiles")).rows[0]?.gold ?? (() => { throw new Error("Qızıl balansı tapılmadı"); })();
  it("pays 9000 gold exactly when the player reaches start+100, once", async () => {
    for (let i = 0; i < 99; i++) expect((await step("forward")).quest).toBeUndefined();
    expect(await gold()).toBe(0);
    const arrived = await step("forward");
    expect(arrived.coordinate).toBe(345);
    expect(arrived.quest).toEqual([{ quest: "coord100", gold: 9000, exp: 0 }]);
    expect(await gold()).toBe(9000);
    await step("back"); expect((await step("forward")).quest).toBeUndefined();
    await db.exec("SELECT daily_quests_read()");
    expect(await gold()).toBe(9000);
  }, 60000);
  it("tapşırıq səhifəsi də 9000 Qızıl verir və təkrar ödəmir", async () => {
    await db.exec(`DELETE FROM daily_quest_completions; DELETE FROM daily_quest_starts; UPDATE profiles SET gold=0; UPDATE player_castles SET coordinate=245, previous_coordinate=245; SELECT daily_quests_read(); UPDATE player_castles SET coordinate=345; SELECT daily_quests_read();`);
    expect(await gold()).toBe(9000);
    const reward = await db.query<{ reward_gold: number }>("SELECT reward_gold FROM daily_quest_completions WHERE quest='coord100'");
    expect(reward.rows[0]?.reward_gold).toBe(9000);
    await db.exec("SELECT daily_quests_read()");
    expect(await gold()).toBe(9000);
  });
  it("going back from the start never pays: only the single forward coordinate counts", async () => {
    await db.exec(`DELETE FROM daily_quest_completions; DELETE FROM daily_quest_starts; UPDATE profiles SET gold=0; UPDATE player_castles SET coordinate=245, previous_coordinate=245;`);
    for (let i = 0; i < 100; i++) expect((await step("back")).quest).toBeUndefined();
    await db.exec("SELECT daily_quests_read()");
    expect(await gold()).toBe(0);
  }, 60000);
  it("players cannot call the reward helper directly", async () => {
    const r = await db.query<{ ok: boolean }>("SELECT has_function_privilege('authenticated','daily_quest_coord_award(uuid,integer,integer)','EXECUTE') ok");
    expect(r.rows[0]?.ok).toBe(false);
  });
  it("300 mob üçün 10000 Qızıl verir və təkrar ödəmir", async () => {
    await db.exec(`DELETE FROM daily_quest_completions; DELETE FROM daily_quest_starts; UPDATE profiles SET gold=0;
      INSERT INTO mob_battles SELECT gen_random_uuid(), '${user}'::uuid, 'won', now() FROM generate_series(1,299);`);
    await db.exec("SELECT daily_quests_read()");
    expect(await gold()).toBe(0);
    await db.exec(`INSERT INTO mob_battles VALUES(gen_random_uuid(), '${user}', 'won', now()); SELECT daily_quests_read();`);
    expect(await gold()).toBe(10000);
    const reward = await db.query<{ reward_gold: number }>("SELECT reward_gold FROM daily_quest_completions WHERE quest='mobs300'");
    expect(reward.rows[0]?.reward_gold).toBe(10000);
    await db.exec("SELECT daily_quests_read()");
    expect(await gold()).toBe(10000);
  });
});
