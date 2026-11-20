import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { beforeAll, afterAll, beforeEach, expect, it } from "vitest";

const db = new PGlite();
const player = "10000000-0000-4000-8000-000000000001";
const image = "data:image/gif;base64,R0lGODlh";
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS 'SELECT NULL::uuid';
    CREATE TABLE profiles(id uuid PRIMARY KEY,exp integer DEFAULT 0,rank_points integer DEFAULT 0,created_at timestamptz DEFAULT now(),energy_at timestamptz DEFAULT now());
    CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS 'SELECT false';
    CREATE TABLE communication_bans(user_id uuid,revoked_at timestamptz);
    CREATE TABLE moderation_events(user_id uuid);
    CREATE TABLE chat_bans(user_id uuid,created_by uuid);
    CREATE TABLE player_presence(user_id uuid PRIMARY KEY,last_seen timestamptz);`);
  for (const suffix of ["_medals_system.sql", "_automatic_medal_awards.sql", "_medals_hidden_presence.sql"]) {
    const file = readdirSync("drizzle/migrations").find(f => f.endsWith(suffix));
    if (!file) throw new Error(`Missing ${suffix}`);
    await db.exec(readFileSync(`drizzle/migrations/${file}`, "utf8"));
  }
  await db.exec(`INSERT INTO game_medals(name,reason,image_url,rule_key)
    SELECT k,k,'${image}',k FROM unnest(ARRAY['exp_100k','exp_1m','exp_2m','rank_10k','clean_30d','clean_60d']) k;`);
}, 30000);
afterAll(async () => db.close());
beforeEach(async () => {
  await db.exec(`TRUNCATE profiles,player_medals,communication_bans,moderation_events,chat_bans,player_presence;
    INSERT INTO profiles(id) VALUES('${player}');`);
});
it.each([[100000,"exp_100k"],[1000000,"exp_1m"],[2000000,"exp_2m"]])("awards EXP medal at %i, not one point earlier", async (value,key) => {
  await db.query("UPDATE profiles SET exp=$1",[value-1]);
  const count = async () => (await db.query("SELECT a.id FROM player_medals a JOIN game_medals m ON m.id=a.medal_id WHERE m.rule_key=$1",[key])).rows.length;
  expect(await count()).toBe(0);
  await db.query("UPDATE profiles SET exp=$1",[value]);
  expect(await count()).toBe(1);
});
it("awards Rank at 10000, not 9999", async () => {
  await db.exec("UPDATE profiles SET rank_points=9999");
  expect((await db.query("SELECT * FROM player_medals")).rows).toHaveLength(0);
  await db.exec("UPDATE profiles SET rank_points=10000");
  expect((await db.query("SELECT * FROM player_medals")).rows).toHaveLength(1);
});
it.each([[30,"clean_30d"],[60,"clean_60d"]])("requires %i full clean days", async (days,key) => {
  const rules = async (age: string,clean: boolean) => (await db.query<{rules:string[]}>("SELECT eligible_medal_rules(0,0,'2026-01-01'::timestamptz,$1,'2026-01-01'::timestamptz+$2::interval) rules",[clean,age])).rows[0]?.rules;
  expect(await rules(`${days} days -1 second`,true)).not.toContain(key);
  expect(await rules(`${days} days`,true)).toContain(key);
  expect(await rules(`${days} days`,false)).not.toContain(key);
});
it.each(["communication_bans","moderation_events","chat_bans"])("withholds discipline awards for %s records", async table => {
  await db.exec(`UPDATE profiles SET created_at=now()-interval '61 days'; INSERT INTO ${table}(user_id) VALUES('${player}'); SELECT award_eligible_medals('${player}');`);
  expect((await db.query("SELECT * FROM player_medals")).rows).toHaveLength(0);
});
it("ignores early-revoked admin bans and never duplicates awards", async () => {
  await db.exec(`UPDATE profiles SET created_at=now()-interval '61 days'; INSERT INTO communication_bans VALUES('${player}',now()); SELECT award_eligible_medals('${player}'); SELECT award_eligible_medals('${player}');`);
  expect((await db.query("SELECT * FROM player_medals")).rows).toHaveLength(2);
});
it("awards age medals on first activity without a background polling request", async () => {
  await db.exec(`UPDATE profiles SET created_at=now()-interval '61 days'; INSERT INTO player_presence VALUES('${player}',now());`);
  expect((await db.query("SELECT * FROM player_medals")).rows).toHaveLength(2);
});
it("awards discipline medals even when online presence is hidden", async () => {
  await db.exec(`UPDATE profiles SET created_at=now()-interval '61 days',energy_at=now()-interval '1 day'; UPDATE profiles SET energy_at=now();`);
  expect((await db.query("SELECT * FROM player_medals")).rows).toHaveLength(2);
  expect((await db.query("SELECT * FROM player_presence")).rows).toHaveLength(0);
});
it("denies ordinary players direct automatic-award execution and medal inserts", async () => {
  const {rows} = await db.query<{execute:boolean}>("SELECT has_function_privilege('authenticated','public.award_eligible_medals(uuid)','EXECUTE') execute");
  expect(rows[0]?.execute).toBe(false);
  await db.exec("SET ROLE authenticated");
  try {
    await expect(db.exec(`INSERT INTO player_medals(user_id,medal_id) SELECT '${player}',id FROM game_medals LIMIT 1`)).rejects.toThrow();
  } finally { await db.exec("RESET ROLE"); }
});