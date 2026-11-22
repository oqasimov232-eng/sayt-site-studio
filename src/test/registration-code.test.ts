import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { matchesRegistrationCode, registrationCodeInput } from "@/lib/registration-code";

const db = new PGlite();
const device = "30000000-0000-4000-8000-000000000001";
beforeAll(async () => {
  await db.exec("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;");
  await db.exec(readFileSync("drizzle/migrations/0107_registration_verification_code.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0108_registration_code_refresh.sql", "utf8"));
}, 30000);
afterAll(async () => db.close());

async function issue(dev = device) {
  const row = (await db.query<{ c: { id: string; code: string } }>("SELECT registration_code_issue('192.0.2.100',$1::uuid) c", [dev])).rows[0];
  if (!row) throw new Error("No challenge");
  return row.c;
}
async function reserve(id: string, code: string, dev = device) {
  return (await db.query<{ result: string }>("SELECT registration_code_reserve('192.0.2.100',$1::uuid,$2::uuid,$3) result", [dev, id, code])).rows[0]?.result;
}

it("requires exactly four matching digits including leading zeroes", () => {
  expect(matchesRegistrationCode("0123", "0123")).toBe(true);
  for (const input of ["123", "01234", "abcd", "9999"]) {
    expect(matchesRegistrationCode(input, "0123")).toBe(false);
  }
  expect(registrationCodeInput.safeParse({ deviceId: device, challengeId: device, code: "123" }).success).toBe(false);
});
it("changes the four-digit code on every refresh without using registration quota", async () => {
  const dev = "30000000-0000-4000-8000-000000000005";
  const before = (await db.query<{ n: number }>("SELECT count(*)::integer n FROM registration_attempts")).rows[0]?.n;
  let previous = await issue(dev);
  for (let i = 0; i < 20; i++) {
    const next = await issue(dev);
    expect(next.code).toMatch(/^\d{4}$/);
    expect(next.code).not.toBe(previous.code);
    expect(next.id).not.toBe(previous.id);
    expect(await reserve(previous.id, previous.code, dev)).toBe("expired");
    previous = next;
  }
  expect((await db.query<{ n: number }>("SELECT count(*)::integer n FROM registration_attempts")).rows[0]?.n).toBe(before);
});
it("creates four digits, rejects a wrong code without using the hourly quota, and accepts the right code once", async () => {
  const c = await issue();
  expect(c.code).toMatch(/^\d{4}$/);
  expect(await reserve(c.id, c.code === "0000" ? "0001" : "0000")).toBe("wrong");
  expect((await db.query<{ n: number }>("SELECT count(*)::integer n FROM registration_attempts")).rows[0]?.n).toBe(0);
  expect(await reserve(c.id, c.code)).toBe("ok");
  expect(await reserve(c.id, c.code)).toBe("expired");
});
it("keeps the two-per-hour IP limit even with correct codes", async () => {
  const second = "30000000-0000-4000-8000-000000000002";
  const third = "30000000-0000-4000-8000-000000000003";
  const c2 = await issue(second);
  expect(await reserve(c2.id, c2.code, second)).toBe("ok");
  const c3 = await issue(third);
  expect(await reserve(c3.id, c3.code, third)).toBe("limited");
});
it("rejects expired challenges and challenges from another device", async () => {
  const dev = "30000000-0000-4000-8000-000000000004";
  const c = await issue(dev);
  expect(await reserve(c.id, c.code, device)).toBe("expired");
  await db.exec(`UPDATE registration_codes SET expires_at=now()-interval '1 second' WHERE device_id='${dev}'`);
  expect(await reserve(c.id, c.code, dev)).toBe("expired");
});