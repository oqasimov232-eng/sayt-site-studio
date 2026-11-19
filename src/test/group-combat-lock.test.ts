import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";

const db = new PGlite();
const a = "10000000-0000-4000-8000-000000000001";
const b = "10000000-0000-4000-8000-000000000002";
const room = "20000000-0000-4000-8000-000000000001";
const battle = "30000000-0000-4000-8000-000000000001";

describe("Waiting group combat exclusion in PostgreSQL", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated;
      CREATE TABLE profiles(id uuid PRIMARY KEY);
      CREATE TABLE group_rooms(id uuid PRIMARY KEY,status text);
      CREATE TABLE group_members(room_id uuid,user_id uuid,active boolean);
      CREATE TABLE pvp_battles(id uuid PRIMARY KEY,attacker_id uuid,defender_id uuid,is_group boolean DEFAULT false);
      CREATE TABLE pvp_members(battle_id uuid,user_id uuid);
      CREATE TABLE duel_requests(sender_id uuid,recipient_id uuid);
      CREATE TABLE mob_battles(user_id uuid);`);
    const migration = readdirSync("drizzle/migrations").find(f => f.endsWith("_group_waiting_combat_guard.sql"));
    if (!migration) throw new Error("Group combat migration is missing");
    await db.exec(readFileSync(`drizzle/migrations/${migration}`, "utf8"));
  }, 30000);
  afterAll(async () => db.close());
  beforeEach(async () => {
    await db.exec(`TRUNCATE profiles,group_rooms,group_members,pvp_battles,pvp_members,duel_requests,mob_battles;
      INSERT INTO profiles VALUES('${a}'),('${b}');
      INSERT INTO group_rooms VALUES('${room}','waiting');
      INSERT INTO group_members VALUES('${room}','${a}',true);`);
  });
  it.each([[a,b],[b,a]])("blocks attacking from or into a waiting group", async (attacker,defender) => {
    await expect(db.query("INSERT INTO pvp_battles VALUES($1,$2,$3,false)", [battle,attacker,defender])).rejects.toThrow(/qrup döyüşü otağındadır/);
    expect((await db.query("SELECT * FROM pvp_battles")).rows).toHaveLength(0);
  });
  it.each([[a,b],[b,a]])("blocks sending a duel from or to a waiting member", async (sender,recipient) => {
    await expect(db.query("INSERT INTO duel_requests VALUES($1,$2)", [sender,recipient])).rejects.toThrow(/qrup döyüşü otağındadır/);
    expect((await db.query("SELECT * FROM duel_requests")).rows).toHaveLength(0);
  });
  it("blocks a previously invited waiting member accepting PvP help", async () => {
    await db.query("INSERT INTO pvp_battles VALUES($1,$2,$2,false)", [battle,b]);
    await expect(db.query("INSERT INTO pvp_members VALUES($1,$2)", [battle,a])).rejects.toThrow(/qrup döyüşü otağındadır/);
  });
  it("blocks mob combat for waiting members", async () => {
    await expect(db.query("INSERT INTO mob_battles VALUES($1)", [a])).rejects.toThrow(/qrup döyüşü otağındadır/);
    expect((await db.query("SELECT * FROM mob_battles")).rows).toHaveLength(0);
  });
  it("allows the group's own PvP battle and membership", async () => {
    await db.query("INSERT INTO pvp_battles VALUES($1,$2,$3,true)", [battle,a,b]);
    await db.query("INSERT INTO pvp_members VALUES($1,$2)", [battle,a]);
    expect((await db.query("SELECT * FROM pvp_members")).rows).toHaveLength(1);
  });
  it.each(["cancelled","finished"])("releases members of a %s room", async status => {
    await db.query("UPDATE group_rooms SET status=$1", [status]);
    await db.query("INSERT INTO pvp_battles VALUES($1,$2,$3,false)", [battle,a,b]);
    await db.query("INSERT INTO duel_requests VALUES($1,$2)", [a,b]);
    await db.query("INSERT INTO mob_battles VALUES($1)", [a]);
    expect((await db.query("SELECT * FROM mob_battles")).rows).toHaveLength(1);
  });
  it("releases players who explicitly left the waiting group", async () => {
    await db.exec("UPDATE group_members SET active=false");
    await db.query("INSERT INTO duel_requests VALUES($1,$2)", [a,b]);
    expect((await db.query("SELECT * FROM duel_requests")).rows).toHaveLength(1);
  });
});