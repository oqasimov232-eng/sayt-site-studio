import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";

const db = new PGlite();
beforeAll(async () => {
  await db.exec("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;");
  await db.exec(readFileSync("drizzle/migrations/0107_registration_hourly_limit.sql", "utf8"));
}, 30000);
afterAll(async () => db.close());
const reserve = async (ip: string, dev: string) =>
  (await db.query<{ ok: boolean }>(`SELECT reserve_registration('${ip}','${dev}') ok`)).rows[0]?.ok;
const d = (n: number) => `20000000-0000-4000-8000-00000000000${n}`;

it("allows 2 registrations per IP per hour, blocks the 3rd", async () => {
  expect(await reserve("192.0.2.5", d(1))).toBe(true);
  expect(await reserve("192.0.2.5", d(2))).toBe(true);
  expect(await reserve("192.0.2.5", d(3))).toBe(false);
});
it("allows again after an hour", async () => {
  await db.exec("UPDATE registration_attempts SET created_at=now()-interval '61 minutes'");
  expect(await reserve("192.0.2.5", d(4))).toBe(true);
});
