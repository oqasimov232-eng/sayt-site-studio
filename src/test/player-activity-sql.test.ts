import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, describe, expect, it } from "vitest";

const db = new PGlite();
const uid = "10000000-0000-4000-8000-000000000001";
describe("Real-activity presence SQL", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${uid}'::uuid $$;
      CREATE FUNCTION regen_energy(uuid) RETURNS void LANGUAGE sql AS $$ SELECT $$;
      CREATE TABLE player_preferences(user_id uuid PRIMARY KEY, show_online boolean DEFAULT true);
      CREATE TABLE player_presence(user_id uuid PRIMARY KEY, last_seen timestamptz, today_date date, today_seconds integer);`);
    await db.exec(readFileSync("drizzle/migrations/0074_real_player_activity_presence.sql", "utf8"));
  }, 30000);
  afterAll(async () => { await db.close(); });
  it("records the last real activity, not the background request time", async () => {
    await db.exec("SELECT player_activity_heartbeat(300000)");
    const result = await db.query<{ idle: number }>("SELECT extract(epoch from now() - last_seen)::int AS idle FROM player_presence WHERE user_id=$1", [uid]);
    expect(result.rows[0]?.idle).toBe(300);
  });
  it("refuses to renew presence at ten minutes of inactivity", async () => {
    const before = await db.query<{ seen: string }>("SELECT last_seen::text AS seen FROM player_presence WHERE user_id=$1", [uid]);
    await db.exec("SELECT player_activity_heartbeat(600000)");
    const after = await db.query<{ seen: string }>("SELECT last_seen::text AS seen FROM player_presence WHERE user_id=$1", [uid]);
    expect(after.rows[0]?.seen).toBe(before.rows[0]?.seen);
  });
  it("does not let an idle tab overwrite more recent real activity", async () => {
    await db.exec("SELECT player_activity_heartbeat(0)");
    const before = await db.query<{ seen: string }>("SELECT last_seen::text AS seen FROM player_presence WHERE user_id=$1", [uid]);
    await db.exec("SELECT player_activity_heartbeat(599999)");
    const after = await db.query<{ seen: string }>("SELECT last_seen::text AS seen FROM player_presence WHERE user_id=$1", [uid]);
    expect(after.rows[0]?.seen).toBe(before.rows[0]?.seen);
  });
  it("denies anonymous execution and permits authenticated callers", async () => {
    const { rows } = await db.query<{ anon: boolean; player: boolean }>(`SELECT
      has_function_privilege('anon','public.player_activity_heartbeat(integer)','EXECUTE') AS anon,
      has_function_privilege('authenticated','public.player_activity_heartbeat(integer)','EXECUTE') AS player`);
    expect(rows[0]?.anon).toBe(false); expect(rows[0]?.player).toBe(true);
  });
});