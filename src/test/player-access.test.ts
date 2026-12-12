import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { describeDevice, trustedClientIp, accessInput } from "@/lib/access-metadata";

const db = new PGlite();
const user = "10000000-0000-4000-8000-000000000001";
const other = "10000000-0000-4000-8000-000000000002";
const device = "20000000-0000-4000-8000-000000000001";
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
    CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce(current_setting('test.admin',true)='yes',false) $$;
    CREATE TABLE public.profiles(id uuid PRIMARY KEY,login text);
    INSERT INTO profiles VALUES('${user}','First'),('${other}','Second');`);
  await db.exec(readFileSync("drizzle/migrations/0077_player_access_admin.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0078_restrict_access_record_grants.sql", "utf8"));
  await db.exec(`SELECT record_player_access('${user}','192.0.2.1','${device}','Android','test');
    SELECT record_player_access('${other}','192.0.2.1','${device}','Android','test');`);
},30000);
afterAll(() => db.close());

it("denies ordinary authenticated users access to all IP/device rows", async () => {
  await db.exec(`SET ROLE authenticated; SET test.admin='no'; SET test.uid='${user}';`);
  expect((await db.query("SELECT * FROM player_access_records")).rows).toEqual([]);
  await db.exec("RESET ROLE");
});
it("denies non-admin matching requests", async () => {
  await db.exec(`SET test.admin='no'; SET test.uid='${user}';`);
  await expect(db.query(`SELECT admin_player_access('${user}')`)).rejects.toThrow("Yalnız administrator");
});
it("does not permit players to forge another player's access record", async () => {
  await db.exec("SET ROLE authenticated");
  await expect(db.exec(`SELECT record_player_access('${other}','192.0.2.5','${device}','Forged','fake')`)).rejects.toThrow("permission denied");
  await db.exec("RESET ROLE");
});
it("shows other nicknames with distinct shared IP and browser evidence to admin", async () => {
  await db.exec(`SET test.admin='yes'; SET test.uid='${user}';`);
  const result = await db.query<{ report: { matches: unknown[]; records: unknown[] } }>(`SELECT admin_player_access('${user}') AS report`);
  expect(result.rows[0]?.report.matches).toEqual([expect.objectContaining({ id: other,login: "Second",same_ip: true,same_device: true })]);
  expect(result.rows[0]?.report.records).toHaveLength(1);
});
it("does not match accounts solely because they report the same phone", async () => {
  await db.exec(`UPDATE player_access_records SET ip='192.0.2.2',device_id=null WHERE user_id='${other}';`);
  const result = await db.query<{ report: { matches: unknown[] } }>(`SELECT admin_player_access('${user}') AS report`);
  expect(result.rows[0]?.report.matches).toEqual([]);
});
it("expires old metadata after 30 days without duplicating repeat visits", async () => {
  await db.exec(`UPDATE player_access_records SET last_seen=now()-interval '31 days' WHERE user_id='${other}';
    SELECT record_player_access('${user}','192.0.2.1','${device}','Android','test');`);
  expect((await db.query("SELECT count(*)::int AS n FROM player_access_records")).rows).toEqual([{n:1}]);
});
it("ignores forwarded addresses and missing or malformed edge headers", () => {
  expect(trustedClientIp(new Headers({"x-forwarded-for":"192.0.2.1, 10.0.0.1"}))).toBe("192.0.2.1");
  expect(trustedClientIp(new Headers({"cf-connecting-ip":"192.0.2.1"}))).toBe("192.0.2.1");
  expect(trustedClientIp(new Headers({"cf-ray":"abc", "cf-connecting-ip":"invalid"}))).toBeNull();
  expect(trustedClientIp(new Headers({"cf-ray":"abc", "cf-connecting-ip":"192.0.2.1"}))).toBe("192.0.2.1");
});
it("reports only available device details and validates random identifiers", () => {
  expect(describeDevice("Mozilla/5.0 (Linux; Android 10; K) Chrome/130.0")).toBe("Android · Chrome");
  expect(describeDevice("Mozilla/5.0 (Linux; Android 13; SM-A525F Build/TP1) Chrome/130.0")).toBe("Android · SM-A525F · Chrome");
  expect(accessInput.safeParse({ deviceId: "someone-else" }).success).toBe(false);
});

it("distinguishes Android application entries from ordinary Chrome", () => {
  expect(describeDevice("Mozilla/5.0 (Linux; Android 10; K) Chrome/130.0 ClanAndroid/1.0")).toBe("Android · CLAN.AZ Tətbiqi");
  expect(describeDevice("Mozilla/5.0 (Linux; Android 10; K) Chrome/130.0")).toBe("Android · Chrome");
});