import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

const db = new PGlite();
const player = "10000000-0000-4000-8000-000000000001";
const other = "10000000-0000-4000-8000-000000000002";
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
    CREATE TABLE profiles(id uuid PRIMARY KEY);
    CREATE TABLE player_access_records(user_id uuid,ip inet,last_seen timestamptz,device_id uuid);
    CREATE TABLE game_access_bans(user_id uuid,ips inet[],device_ids uuid[],revoked_at timestamptz);
    INSERT INTO profiles VALUES('${player}'),('${other}');
    INSERT INTO player_access_records VALUES('${player}','192.0.2.1',now(),null);`);
  for (const name of ["0105_click_flood_brake.sql", "0106_flood_repeat_without_arbitrary_window.sql"]) {
    await db.exec(readFileSync(`drizzle/migrations/${name}`, "utf8"));
  }
}, 30000);
afterAll(async () => db.close());
beforeEach(async () => {
  await db.exec(`TRUNCATE player_flood_blocks,flood_violations; SELECT set_config('app.uid','${player}',false);`);
});
const report = async () => (await db.query<{ result: { level: number } }>("SELECT report_flood() result")).rows[0]?.result;
it("records the first warning once during the five-second cooldown", async () => {
  expect((await report())?.level).toBe(1);
  expect((await report())?.level).toBe(1);
  expect((await db.query("SELECT * FROM flood_violations")).rows).toHaveLength(1);
});
it("blocks the second violation for 30 minutes even if more than ten minutes passed", async () => {
  await report();
  await db.exec("UPDATE player_flood_blocks SET last_strike_at=now()-interval '1 day'");
  expect((await report())?.level).toBe(2);
  const r = (await db.query<{ seconds: number; blocked: boolean; other_blocked: boolean }>(`SELECT extract(epoch FROM blocked_until-now())::float8 seconds, game_account_blocked('${player}') blocked, game_account_blocked('${other}') other_blocked FROM player_flood_blocks`)).rows[0];
  expect(r?.seconds).toBeGreaterThan(1798);
  expect(r?.seconds).toBeLessThanOrEqual(1800);
  expect(r?.blocked).toBe(true);
  expect(r?.other_blocked).toBe(false);
});
it("records the caller identity, recorded IP and server timestamp for admin review", async () => {
  await report();
  const row = (await db.query<{ user_id: string; ip: string; recent: boolean }>("SELECT user_id,host(ip) ip, created_at>now()-interval '5 seconds' recent FROM flood_violations")).rows[0];
  expect(row?.user_id).toBe(player);
  expect(row?.ip).toBe("192.0.2.1");
  expect(row?.recent).toBe(true);
});
it("does not extend the block or duplicate the audit on repeated reports", async () => {
  await report();
  await db.exec("UPDATE player_flood_blocks SET last_strike_at=now()-interval '6 seconds'");
  await report();
  const before = (await db.query("SELECT blocked_until FROM player_flood_blocks")).rows[0];
  expect((await report())?.level).toBe(2);
  expect((await db.query("SELECT blocked_until FROM player_flood_blocks")).rows[0]).toEqual(before);
  expect((await db.query("SELECT * FROM flood_violations")).rows).toHaveLength(2);
});
it("allows play again after the 30-minute block expires", async () => {
  await report();
  await db.exec("UPDATE player_flood_blocks SET last_strike_at=now()-interval '6 seconds'");
  await report();
  await db.exec("UPDATE player_flood_blocks SET blocked_until=now()-interval '1 second'");
  expect((await db.query<{ blocked: boolean }>(`SELECT game_account_blocked('${player}') blocked`)).rows[0]?.blocked).toBe(false);
  expect((await report())?.level).toBe(1);
});