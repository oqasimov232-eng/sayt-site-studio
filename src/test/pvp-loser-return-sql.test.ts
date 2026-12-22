import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const db = new PGlite();
const loser = "30000000-0000-4000-8000-000000000001";
const winner = "30000000-0000-4000-8000-000000000002";
const battle = "30000000-0000-4000-8000-000000000003";

beforeAll(async () => {
  await db.exec(`
    CREATE TABLE profiles(id uuid PRIMARY KEY,login text,level int,side text);
    CREATE TABLE player_presence(user_id uuid PRIMARY KEY,last_seen timestamptz);
    CREATE TABLE pvp_battles(id uuid PRIMARY KEY,attacker_id uuid,defender_id uuid,status text,winner int,created_at timestamptz,completed_at timestamptz);
    CREATE TABLE pvp_members(battle_id uuid,user_id uuid,team int,hp int);
    CREATE FUNCTION pvp_pending_return(_uid uuid) RETURNS jsonb LANGUAGE sql AS 'SELECT NULL::jsonb';
    INSERT INTO profiles VALUES('${loser}','Loser',12,'insan'),('${winner}','Winner',12,'vampir');
    INSERT INTO pvp_battles VALUES('${battle}','${loser}','${winner}','finished',2,'2026-12-22 08:20+00','2026-12-22 08:34+00');
    INSERT INTO pvp_members VALUES('${battle}','${loser}',1,0),('${battle}','${winner}',2,500);
    INSERT INTO player_presence VALUES('${loser}','2026-12-22 08:30+00'),('${winner}','2026-12-22 08:30+00');`);
  const file = readdirSync("drizzle/migrations").find(name => name.endsWith("pvp_loser_return_protection.sql"));
  await db.exec(readFileSync(`drizzle/migrations/${file}`, "utf8"));
});
afterAll(() => db.close());

const blocker = async (id: string) =>
  (await db.query<{ r: { login: string } | null }>(`SELECT pvp_absent_attacker('${id}') r`)).rows[0]!.r;

describe("uduzanın qayıdış qoruması", () => {
  it("döyüşdə vurub sonra uduzan, klik etməyənə qədər hücumdan qorunur", async () => {
    expect((await blocker(loser))?.login).toBe("Winner");
  });
  it("qalib qorunmur", async () => {
    expect(await blocker(winner)).toBeNull();
  });
  it("uduzan oyuna qayıdıb klik edəndə qoruma bitir", async () => {
    await db.exec(`UPDATE player_presence SET last_seen='2026-12-22 08:35+00' WHERE user_id='${loser}'`);
    expect(await blocker(loser)).toBeNull();
  });
});
