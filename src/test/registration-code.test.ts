import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { matchesRegistrationCode, registrationCodeInput } from "@/lib/registration-code";

const db = new PGlite();
const device = "30000000-0000-4000-8000-000000000001";
beforeAll(async () => {
  await db.exec("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;");
  await db.exec(readFileSync("drizzle/migrations/0107_registration_verification_code.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0108_registration_code_refresh.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0109_registration_completed_quota.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0110_registration_approved_permits.sql", "utf8"));
  await db.exec(`
    CREATE TABLE profiles(id uuid PRIMARY KEY,login text UNIQUE,name text CHECK(name <> 'fail'),gender text,about text,side text,referrer text);
    CREATE TABLE signup_fixture(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),email text,raw_user_meta_data jsonb);
    CREATE TRIGGER create_profile AFTER INSERT ON signup_fixture FOR EACH ROW EXECUTE FUNCTION handle_new_user();
  `);
}, 30000);
beforeEach(async () => {
  await db.exec("DELETE FROM signup_fixture; DELETE FROM profiles; DELETE FROM registration_attempts; DELETE FROM registration_codes; DELETE FROM registration_permits;");
});
afterAll(async () => db.close());

async function issue(dev = device, ip = "192.0.2.100") {
  const row = (await db.query<{ c: { id: string; code: string } }>("SELECT registration_code_issue($2::inet,$1::uuid) c", [dev, ip])).rows[0];
  if (!row) throw new Error("No challenge");
  return row.c;
}
async function reserve(id: string, code: string, dev = device, ip = "192.0.2.100") {
  return (await db.query<{ result: string }>("SELECT registration_code_reserve($4::inet,$1::uuid,$2::uuid,$3) result", [dev, id, code, ip])).rows[0]?.result;
}
const count = async () => (await db.query<{ n: number }>("SELECT count(*)::integer n FROM registration_attempts")).rows[0]?.n;
async function signup(id: string, dev = device, login = "player", name = "name") {
  await db.query("INSERT INTO signup_fixture(email,raw_user_meta_data) VALUES($1,$2::jsonb)", [
    `${login}@qanli.local`, JSON.stringify({ login, name, registration_device: dev, registration_challenge: id }),
  ]);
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
  const first = await issue();
  expect(await reserve(first.id, first.code)).toBe("ok");
  expect(await count()).toBe(0);
  await signup(first.id);
  const c2 = await issue(second);
  expect(await reserve(c2.id, c2.code, second)).toBe("ok");
  await signup(c2.id, second, "second");
  expect(await count()).toBe(2);
  const c3 = await issue(third);
  expect(await reserve(c3.id, c3.code, third)).toBe("limited");
});
it("does not spend quota when profile creation fails and allows a fresh retry", async () => {
  const c = await issue();
  expect(await reserve(c.id, c.code)).toBe("ok");
  await expect(signup(c.id, device, "failed", "fail")).rejects.toThrow();
  expect(await count()).toBe(0);
  const retry = await issue();
  expect(await reserve(retry.id, retry.code)).toBe("ok");
  await signup(retry.id);
  expect(await count()).toBe(1);
});
it("keeps an approved signup valid when its displayed code is refreshed", async () => {
  const approved = await issue();
  expect(await reserve(approved.id, approved.code)).toBe("ok");
  const refreshed = await issue();
  expect(refreshed.id).not.toBe(approved.id);
  await signup(approved.id);
  expect(await count()).toBe(1);
  await expect(signup(approved.id, device, "replay")).rejects.toThrow();
  expect(await count()).toBe(1);
});
it("gives an approved code its own ten-minute signup lifetime", async () => {
  const c = await issue();
  expect(await reserve(c.id, c.code)).toBe("ok");
  await db.exec("UPDATE registration_codes SET expires_at=now()-interval '1 second'");
  const lifetime = (await db.query<{ seconds: number }>("SELECT extract(epoch FROM expires_at-now())::integer seconds FROM registration_permits")).rows[0];
  expect(lifetime?.seconds).toBeGreaterThanOrEqual(590);
  expect(lifetime?.seconds).toBeLessThanOrEqual(600);
  await signup(c.id);
  expect(await count()).toBe(1);
});
it("rejects expired permits and permits supplied by another device", async () => {
  const c = await issue();
  expect(await reserve(c.id, c.code)).toBe("ok");
  await expect(signup(c.id, "30000000-0000-4000-8000-000000000009")).rejects.toThrow();
  await db.exec("UPDATE registration_permits SET expires_at=now()-interval '1 second'");
  await expect(signup(c.id)).rejects.toThrow();
  expect(await count()).toBe(0);
});
it("blocks challenge replay and bypassing server verification without spending quota", async () => {
  const c = await issue();
  await expect(signup(c.id)).rejects.toThrow();
  expect(await count()).toBe(0);
  expect(await reserve(c.id, c.code)).toBe("ok");
  await signup(c.id);
  await expect(signup(c.id, device, "replay")).rejects.toThrow();
  expect(await count()).toBe(1);
});
it("rechecks quota at profile commit when multiple valid codes were reserved", async () => {
  const devices = [device, "30000000-0000-4000-8000-000000000002", "30000000-0000-4000-8000-000000000003"];
  const codes = [];
  for (const dev of devices) {
    const c = await issue(dev);
    expect(await reserve(c.id, c.code, dev)).toBe("ok");
    codes.push({ dev, id: c.id });
  }
  expect(await count()).toBe(0);
  for (const [index, c] of codes.entries()) {
    if (index < 2) await signup(c.id, c.dev, `player${index}`);
    else await expect(signup(c.id, c.dev, `player${index}`)).rejects.toThrow("1 saatda ən çox 2");
  }
  expect(await count()).toBe(2);
});
it("limits the same device to two successes even if its IP changes", async () => {
  for (let i = 1; i <= 2; i++) {
    const ip = `192.0.2.${i}`;
    const c = await issue(device, ip);
    expect(await reserve(c.id, c.code, device, ip)).toBe("ok");
    await signup(c.id, device, `player${i}`);
  }
  const third = await issue(device, "192.0.2.3");
  expect(await reserve(third.id, third.code, device, "192.0.2.3")).toBe("limited");
  expect(await count()).toBe(2);
});
it("allows another success after one hour", async () => {
  for (let i = 1; i <= 2; i++) {
    const c = await issue();
    expect(await reserve(c.id, c.code)).toBe("ok");
    await signup(c.id, device, `player${i}`);
  }
  await db.exec("UPDATE registration_attempts SET created_at=now()-interval '61 minutes'");
  const c = await issue();
  expect(await reserve(c.id, c.code)).toBe("ok");
  await signup(c.id, device, "third");
  expect(await count()).toBe(3);
});
it("rejects expired challenges and challenges from another device", async () => {
  const dev = "30000000-0000-4000-8000-000000000004";
  const c = await issue(dev);
  expect(await reserve(c.id, c.code, device)).toBe("expired");
  await db.exec(`UPDATE registration_codes SET expires_at=now()-interval '1 second' WHERE device_id='${dev}'`);
  expect(await reserve(c.id, c.code, dev)).toBe("expired");
});