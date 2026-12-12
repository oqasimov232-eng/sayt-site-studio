import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";

const db = new PGlite();
type Report = { total: number; players: { id: string; login: string }[] };
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '10000000-0000-4000-8000-000000000001'::uuid $$;
    CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce(current_setting('test.admin',true)='yes',false) $$;
    CREATE TABLE profiles(id uuid PRIMARY KEY, login text);
    CREATE TABLE player_access_records(user_id uuid,device text,last_seen timestamptz);
    INSERT INTO profiles SELECT ('10000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'Player'||n FROM generate_series(1,13) n;
    INSERT INTO player_access_records SELECT id,'Android · CLAN.AZ Tətbiqi',now()-interval '1 minute' FROM profiles WHERE login NOT IN ('Player12','Player13');
    INSERT INTO player_access_records SELECT id,'Android · CLAN.AZ Tətbiqi',now()-interval '2 minutes' FROM profiles WHERE login='Player1';
    INSERT INTO player_access_records SELECT id,'Android · Chrome',now() FROM profiles WHERE login='Player12';
    INSERT INTO player_access_records SELECT id,'Android · CLAN.AZ Tətbiqi',now()-interval '31 days' FROM profiles WHERE login='Player13';`);
  await db.exec(readFileSync("drizzle/migrations/0201_admin_android_app_players.sql", "utf8"));
}, 30000);
afterAll(() => db.close());

it("rejects non-administrators", async () => {
  await db.exec("SET test.admin='no'");
  await expect(db.query("SELECT admin_android_app_players(0)")).rejects.toThrow("Yalnız administrator");
});
it("counts distinct recent app players and pages ten at a time", async () => {
  await db.exec("SET test.admin='yes'");
  const first = (await db.query<{ report: Report }>("SELECT admin_android_app_players(0) AS report")).rows[0]?.report;
  const second = (await db.query<{ report: Report }>("SELECT admin_android_app_players(1) AS report")).rows[0]?.report;
  expect(first?.total).toBe(11);
  expect(first?.players).toHaveLength(10);
  expect(second?.players).toHaveLength(1);
  const players = [...(first?.players ?? []), ...(second?.players ?? [])];
  expect(new Set(players.map(player => player.id)).size).toBe(11);
  expect(players.some(player => player.login === "Player12" || player.login === "Player13")).toBe(false);
});
it("rejects invalid pages and anonymous execution", async () => {
  await expect(db.query("SELECT admin_android_app_players(-1)")).rejects.toThrow("Səhifə düzgün deyil");
  await db.exec("SET ROLE anon");
  await expect(db.query("SELECT public.admin_android_app_players(0)")).rejects.toThrow("permission denied");
  await db.exec("RESET ROLE");
});