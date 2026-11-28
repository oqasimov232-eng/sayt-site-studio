import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, describe, expect, it } from "vitest";

const db = new PGlite();
const uid = "10000000-0000-4000-8000-000000000001";
const other = "10000000-0000-4000-8000-000000000002";
type Challenge = { required: boolean; id: string; target: number; choices: number[]; retry_seconds: number };
async function read() {
  const result = await db.query<{ c: Challenge }>("SELECT read_mob_confirmation() AS c");
  const c = result.rows[0]?.c;
  if (!c) throw new Error("Missing confirmation");
  return c;
}
async function win() {
  const battle = await db.query<{ id: string }>("INSERT INTO mob_battles(user_id) VALUES($1) RETURNING id", [uid]);
  const id = battle.rows[0]?.id;
  if (!id) throw new Error("Missing battle");
  await db.query("UPDATE mob_battles SET status='won' WHERE id=$1", [id]);
  return id;
}
describe("mob confirmation", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY);
      INSERT INTO profiles VALUES('${uid}'),('${other}');
      CREATE TABLE mob_battles(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, status text DEFAULT 'active', round int DEFAULT 1, player_hp int DEFAULT 50, mob_hp int DEFAULT 50);
      SELECT set_config('test.uid','${uid}',false);`);
    await db.exec(readFileSync("drizzle/migrations/0147_mob_confirmation_every_50_wins.sql", "utf8"));
  }, 30000);
  afterAll(async () => { await db.close(); });

  it("allows 49 wins and requires confirmation on exactly the 50th", async () => {
    for (let i = 0; i < 49; i++) await win();
    expect((await read()).required).toBe(false);
    await win();
    const c = await read();
    expect(c.required).toBe(true);
    expect(c.choices).toHaveLength(4);
    expect(new Set(c.choices).size).toBe(4);
    expect(c.choices).toContain(c.target);
    expect((await db.query<{ due: boolean }>("SELECT mob_confirmation_due AS due FROM profiles WHERE id=$1", [uid])).rows[0]?.due).toBe(true);
  });

  it("blocks direct new battles and active hits while confirmation is due", async () => {
    await expect(db.query("INSERT INTO mob_battles(user_id) VALUES($1)", [uid])).rejects.toThrow("rəqəm təsdiqini");
    // Pre-existing active battles cannot be used as an alternative route.
    await db.exec("ALTER TABLE mob_battles DISABLE TRIGGER guard_mob_confirmation");
    const b = await db.query<{ id: string }>("INSERT INTO mob_battles(user_id) VALUES($1) RETURNING id", [uid]);
    await db.exec("ALTER TABLE mob_battles ENABLE TRIGGER guard_mob_confirmation");
    await expect(db.query("UPDATE mob_battles SET round=round+1 WHERE id=$1", [b.rows[0]?.id])).rejects.toThrow("rəqəm təsdiqini");
  });

  it("rotates a wrong answer, rejects stale and rapid submissions, and survives reloads", async () => {
    const c = await read();
    expect((await read()).id).toBe(c.id);
    const wrong = c.choices.find(n => n !== c.target);
    if (wrong === undefined) throw new Error("Missing wrong choice");
    await db.query("SELECT answer_mob_confirmation($1,$2)", [c.id, wrong]);
    const next = await read();
    expect(next.id).not.toBe(c.id);
    expect(next.retry_seconds).toBe(2);
    await db.query("SELECT answer_mob_confirmation($1,$2)", [next.id, next.target]);
    expect((await read()).required).toBe(true);
    await db.query("UPDATE mob_confirmation_state SET retry_at=clock_timestamp()-interval '1 second' WHERE user_id=$1", [uid]);
    await db.query("SELECT answer_mob_confirmation($1,$2)", [c.id, c.target]);
    expect((await read()).required).toBe(true);
  });

  it("keeps other players independent and the state inaccessible to player writes", async () => {
    await db.query("SELECT set_config('test.uid',$1,false)", [other]);
    expect((await read()).required).toBe(false);
    const own = await db.query<{ c: { required: boolean } }>("SELECT answer_mob_confirmation($1,1) AS c", [uid]);
    expect(own.rows[0]?.c.required).toBe(false);
    expect((await db.query<{ allowed: boolean }>("SELECT has_table_privilege('authenticated','mob_confirmation_state','UPDATE') AS allowed")).rows[0]?.allowed).toBe(false);
    await db.query("SELECT set_config('test.uid',$1,false)", [uid]);
    expect((await read()).required).toBe(true);
  });

  it("resets only after a correct answer and asks again after another 50 wins", async () => {
    const c = await read();
    await db.query("SELECT answer_mob_confirmation($1,$2)", [c.id, c.target]);
    expect((await read()).required).toBe(false);
    const id = await win();
    await db.query("UPDATE mob_battles SET status='won' WHERE id=$1", [id]);
    expect((await db.query<{ wins: number }>("SELECT wins FROM mob_confirmation_state WHERE user_id=$1", [uid])).rows[0]?.wins).toBe(1);
    for (let i = 0; i < 48; i++) await win();
    expect((await read()).required).toBe(false);
    await win();
    expect((await read()).required).toBe(true);
  });
});