import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

const db = new PGlite();
const player = "10000000-0000-4000-8000-000000000001";
const a = "11111111-1111-4111-a111-111111111111";
const b = "22222222-2222-4222-a222-222222222222";
type Entry = { warn: boolean; concurrent: boolean; device?: string; ip?: string };
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;`);
  await db.exec(readFileSync("drizzle/migrations/0167_browser_entry_warning.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0168_browser_entry_live_clicks.sql", "utf8"));
}, 30000);
afterAll(async () => db.close());
beforeEach(async () => { await db.exec(`TRUNCATE player_browser_entries; SELECT set_config('app.uid','${player}',false);`); });
const touch = async (key: string, confirm = false) => (await db.query<{ r: Entry }>(
  "SELECT browser_entry_touch($1,$2,$3,$4,$5) r", [player, key, key === a ? "192.0.2.1" : "192.0.2.2", key === a ? "iPhone · Safari" : "Android · Chrome", confirm])).rows[0]!.r;

it("does not warn the only browser of an account", async () => {
  expect((await touch(a)).warn).toBe(false);
  expect((await touch(a)).warn).toBe(false);
});
it("warns both browsers while both are active, even after Davam et", async () => {
  await touch(a);
  expect(await touch(b)).toMatchObject({ warn: true, concurrent: true, device: "iPhone · Safari", ip: "192.0.2.1" });
  expect(await touch(a)).toMatchObject({ warn: true, concurrent: true, device: "Android · Chrome", ip: "192.0.2.2" });
  expect((await touch(b, true)).warn).toBe(true);
  expect((await touch(a, true)).warn).toBe(true);
});
it("lets the remaining browser continue once the other signs out", async () => {
  await touch(a); await touch(b);
  await db.exec(`SELECT browser_entry_leave('${a}')`);
  expect(await touch(b)).toMatchObject({ warn: true, concurrent: false });
  expect((await touch(b, true)).warn).toBe(false);
  expect((await touch(b)).warn).toBe(false);
});
it("warns a returning browser once after another browser was confirmed", async () => {
  await touch(a); await touch(b, true);
  await db.exec(`UPDATE player_browser_entries SET last_seen = now() - interval '5 minutes'`);
  expect(await touch(a)).toMatchObject({ warn: true, concurrent: false, device: "Android · Chrome" });
  expect((await touch(a, true)).warn).toBe(false);
  expect((await touch(a)).warn).toBe(false);
});
it("lets Davam et through at once when the other browser has stopped clicking", async () => {
  await touch(a); await touch(b);
  await db.exec(`UPDATE player_browser_entries SET last_seen = now() - interval '16 seconds' WHERE browser_key = '${a}'`);
  expect(await touch(b, true)).toMatchObject({ warn: false, concurrent: false });
  expect((await touch(b)).warn).toBe(false);
});
it("brings the warning back on both sides when the idle browser clicks again", async () => {
  await touch(a); await touch(b);
  await db.exec(`UPDATE player_browser_entries SET last_seen = now() - interval '16 seconds' WHERE browser_key = '${a}'`);
  await touch(b, true);
  expect(await touch(a)).toMatchObject({ warn: true, concurrent: true });
  expect(await touch(b)).toMatchObject({ warn: true, concurrent: true });
});
