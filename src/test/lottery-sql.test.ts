import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
const db = new PGlite();
const ids = ["10000000-0000-4000-8000-000000000001", "10000000-0000-4000-8000-000000000002", "10000000-0000-4000-8000-000000000003", "10000000-0000-4000-8000-000000000004", "10000000-0000-4000-8000-000000000005"];
async function user(index: number) { const id = ids[index]; if (!id) throw new Error("Missing fixture"); await db.query("select set_config('test.user',$1,false)", [id]); }
async function state() { const r = await db.query<{ data: { round: { id: string; fund: number; closes_at: string }; mine: number; total: number; history: { prize: number; burned: number }[] } }>("select lottery_read(1) data"); const row = r.rows[0]; if (!row) throw new Error("Missing state"); return row.data; }
async function buy(quantity: number, request = crypto.randomUUID()) { const s = await state(); await db.query("select lottery_buy($1,$2,$3)", [s.round.id, quantity, request]); return { round: s.round.id, request }; }
async function due() { await db.exec("update lottery_rounds set closes_at=now()-interval '1 second' where status='open'; select lottery_settle();"); }
describe("lottery isolated SQL", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE SCHEMA extensions;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.user',true),'')::uuid $$;
      CREATE FUNCTION assert_game_access() RETURNS void LANGUAGE sql AS $$ SELECT $$;
      CREATE FUNCTION extensions.gen_random_bytes(integer) RETURNS bytea LANGUAGE sql AS $$ SELECT decode('00000000','hex') $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY,login text,level integer DEFAULT 5,side text DEFAULT 'insan',vip_until timestamptz,gold integer DEFAULT 1000000,brilliant integer DEFAULT 150);
      GRANT SELECT ON profiles TO authenticated;`);
    const sql = readFileSync("drizzle/migrations/0128_gold_lottery.sql", "utf8").replace("CREATE EXTENSION IF NOT EXISTS pg_cron;", "");
    await db.exec(sql);
    await db.exec(readFileSync("drizzle/migrations/0129_lottery_explicit_readonly_grants.sql", "utf8"));
  }, 30000);
  afterAll(async () => db.close());
  beforeEach(async () => {
    await db.exec("RESET ROLE; TRUNCATE lottery_tickets,lottery_rounds,profiles RESTART IDENTITY CASCADE;");
    for (const [i, id] of ids.entries()) await db.query("INSERT INTO profiles(id,login) VALUES($1,$2)", [id, `P${i}`]);
    await user(0);
  });
  it("charges 20,000 per ticket and leaves Brilliant unchanged", async () => {
    await buy(1); const r = await db.query<{ gold: number; brilliant: number }>("select gold,brilliant from profiles where id=auth.uid()");
    expect(r.rows[0]).toEqual({ gold: 980000, brilliant: 150 }); expect((await state()).round.fund).toBe(20000);
  });
  it("rejects sixth ticket even after carryover", async () => {
    await buy(5); const before = await state(); await due(); const after = await state();
    expect(after.round.id).toBe(before.round.id); expect(after.round.fund).toBe(100000); expect(after.mine).toBe(5);
    await expect(buy(1)).rejects.toThrow(/maksimum 5/);
  });
  it.each([[2, 160000, 40000], [3, 195000, 105000], [4, 200000, 200000], [5, 250000, 250000]])("settles %i participants with the agreed prize", async (people, prize, burned) => {
    for (let i = 0; i < people; i++) { await user(i); await buy(5); }
    await due(); const s = await state(); expect(s.history[0]).toMatchObject({ prize, burned }); expect(s.round.fund).toBe(0);
    const r = await db.query<{ gold: number }>("select sum(gold)::integer gold from profiles"); expect(r.rows[0]?.gold).toBe(5000000 - burned);
  });
  it("settles exactly once and retries the same purchase without charging", async () => {
    const old = await buy(2); await db.query("select lottery_buy($1,2,$2)", [old.round, old.request]); expect((await state()).mine).toBe(2);
    await user(1); await buy(1); await due(); await db.exec("select lottery_settle(); select lottery_settle();");
    await user(0); await db.query("select lottery_buy($1,2,$2)", [old.round, old.request]); expect((await state()).history).toHaveLength(1); expect((await state()).mine).toBe(0);
  });
  it("rejects inadequate balance atomically", async () => {
    await db.exec("update profiles set gold=19999 where id=auth.uid()"); await expect(buy(1)).rejects.toThrow(/Qızıl kifayət/); expect((await state()).total).toBe(0);
  });
  it("uses Baku midnight for the closing time", async () => {
    await state(); const r = await db.query<{ closing_hour: number }>("select extract(hour from closes_at AT TIME ZONE 'Asia/Baku')::integer as closing_hour from lottery_rounds"); expect(r.rows[0]?.closing_hour).toBe(0);
  });
  it("prevents direct balance, ticket, and round writes and anonymous purchases", async () => {
    await state(); await db.exec("SET ROLE authenticated");
    await expect(db.exec("update profiles set gold=99999999")).rejects.toThrow(/permission denied/);
    await expect(db.exec("update lottery_rounds set fund=99999999")).rejects.toThrow(/permission denied/);
    await expect(db.exec("insert into lottery_tickets default values")).rejects.toThrow(/permission denied/);
    await db.exec("RESET ROLE; SET ROLE anon"); await expect(db.exec("select lottery_buy(gen_random_uuid(),1,gen_random_uuid())")).rejects.toThrow(/permission denied/); await db.exec("RESET ROLE");
  });
  it("resets five-ticket allowance only after a finished draw", async () => {
    await buy(5); await user(1); await buy(1); await due(); await user(0); await buy(5); expect((await state()).mine).toBe(5);
  });
});