import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const db = new PGlite();
const human = "10000000-0000-4000-8000-000000000001";
const vampire = "10000000-0000-4000-8000-000000000002";
describe("faction tournament isolated SQL", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.user',true),'')::uuid $$;
      CREATE FUNCTION assert_game_access() RETURNS void LANGUAGE sql AS $$ SELECT $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY, login text, side text, level integer DEFAULT 3, gold integer DEFAULT 100000, brilliant integer DEFAULT 0, exp integer DEFAULT 0, vip_until timestamptz);
      CREATE TABLE pvp_battles(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), attacker_id uuid, defender_id uuid, rank_reward integer, is_group boolean, status text DEFAULT 'active', winner integer);
      CREATE TABLE pvp_members(battle_id uuid, user_id uuid, team integer, hp integer, max_hp integer, stats jsonb, fighting boolean);
      CREATE TABLE mob_battles(user_id uuid,status text);
      CREATE TABLE dragon_members(user_id uuid,active boolean);
      CREATE TABLE zombie_members(user_id uuid,active boolean);
      CREATE TABLE group_rooms(id uuid,status text);
      CREATE TABLE group_members(user_id uuid,room_id uuid,active boolean);
      CREATE TABLE system_messages(user_id uuid,body text);
      CREATE FUNCTION pvp_current(uuid) RETURNS uuid LANGUAGE sql AS $$ SELECT b.id FROM pvp_battles b JOIN pvp_members m ON m.battle_id=b.id WHERE m.user_id=$1 AND b.status='active' LIMIT 1 $$;
      CREATE FUNCTION pvp_rank_reward(text,text) RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;
      CREATE FUNCTION player_battle_stats(uuid) RETURNS TABLE(hp integer) LANGUAGE sql AS $$ SELECT 100 $$;
      CREATE FUNCTION apply_level_up(uuid) RETURNS integer LANGUAGE sql AS $$ SELECT 3 $$;
      GRANT SELECT ON profiles TO authenticated;`);
    await db.exec(readFileSync("drizzle/migrations/0234_faction_tournament.sql", "utf8"));
    await db.exec(`CREATE SCHEMA cron; CREATE FUNCTION cron.schedule(text,text,text) RETURNS bigint LANGUAGE sql AS $$ SELECT 1::bigint $$;
      CREATE TABLE player_presence(user_id uuid,last_seen timestamptz,today_date date,today_seconds integer); CREATE TABLE pvp_invitations(battle_id uuid,status text);
      ALTER TABLE pvp_members ADD COLUMN active boolean DEFAULT true; ALTER TABLE pvp_battles ADD COLUMN completed_at timestamptz;
      CREATE FUNCTION group_cancel(uuid) RETURNS void LANGUAGE sql AS $$ UPDATE group_rooms SET status='cancelled' WHERE id=$1 $$;`);
    const daily = readdirSync("drizzle/migrations").find(file => file.endsWith("faction_daily_auto.sql")) ?? "";
    await db.exec(readFileSync(`drizzle/migrations/${daily}`, "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0239_faction_2000_daily_activity.sql", "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0241_faction_ticket_same_day_sales.sql", "utf8"));
    // Freeze only fixture functions at noon Baku; never depend on the test machine clock.
    const functions = await db.query<{ definition: string }>("SELECT pg_get_functiondef(oid) definition FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('faction_tour_event','faction_tour_buy','faction_tour_read')");
    for (const fn of functions.rows) await db.exec(fn.definition.replaceAll("now()", "'2026-12-22T08:00:00Z'::timestamptz"));
  });
  afterAll(async () => db.close());
  beforeEach(async () => {
    await db.exec("RESET ROLE; TRUNCATE profiles,pvp_battles,pvp_members,system_messages,mob_battles,player_presence CASCADE;");
    await db.query("INSERT INTO profiles(id,login,side) VALUES($1,'Human','insan'),($2,'Vampire','vampir')", [human, vampire]);
    await db.exec("INSERT INTO player_presence SELECT id,now(),('2026-12-22T08:00:00Z'::timestamptz AT TIME ZONE 'Asia/Baku')::date,3600 FROM profiles");
    await db.query("SELECT set_config('test.user',$1,false)", [human]);
  });
  it("opens only on the event day from midnight until 20:00 Baku", async () => {
    const event = "2026-12-23T16:00:00Z";
    for (const [at, expected] of [["2026-12-22T19:59:59Z", false], ["2026-12-22T20:00:00Z", true], ["2026-12-23T15:59:59Z", true], [event, false], ["2026-12-23T16:30:00Z", false]] as const) {
      const result = await db.query<{ open: boolean }>("SELECT faction_ticket_sales_open($1::timestamptz,$2::timestamptz) open", [at, event]);
      expect(result.rows[0]?.open).toBe(expected);
    }
  });
  it("rejects tomorrow tickets without charging and reports closed sales", async () => {
    await db.exec("CREATE OR REPLACE FUNCTION faction_tour_event(_at timestamptz DEFAULT now()) RETURNS timestamptz LANGUAGE sql AS $$ SELECT '2026-12-23T16:00:00Z'::timestamptz $$");
    try {
      await expect(db.exec("SELECT faction_tour_buy()")).rejects.toThrow(/00:00/);
      expect((await db.query<{ gold: number }>("SELECT gold FROM profiles WHERE id=auth.uid()")).rows[0]?.gold).toBe(100000);
      expect((await db.query<{ open: boolean }>("SELECT (faction_tour_read()->>'sales_open')::boolean open")).rows[0]?.open).toBe(false);
    } finally {
      await db.exec(readFileSync("drizzle/migrations/0239_faction_2000_daily_activity.sql", "utf8").split("DO $patch$")[0]!.replaceAll("now()", "'2026-12-22T08:00:00Z'::timestamptz"));
    }
  });
  it("charges exactly 20000 and prevents a duplicate ticket", async () => {
    await db.exec("SELECT faction_tour_buy()");
    expect((await db.query<{ gold: number }>("SELECT gold FROM profiles WHERE id=auth.uid()")).rows[0]?.gold).toBe(80000);
    await expect(db.exec("SELECT faction_tour_buy()")).rejects.toThrow(/artıq var/);
  });
  it("requires level 3 and sufficient gold", async () => {
    await db.exec("UPDATE profiles SET level=2 WHERE id=auth.uid()");
    await expect(db.exec("SELECT faction_tour_buy()")).rejects.toThrow(/3-cü/);
    await db.exec("UPDATE profiles SET level=3,gold=19999 WHERE id=auth.uid()");
    await expect(db.exec("SELECT faction_tour_buy()")).rejects.toThrow(/20000/);
  });
  it("schedules every day at 20:00 Baku", async () => {
    const tuesday = await db.query<{ event: string }>("SELECT faction_tour_event('2026-12-22T08:30:00+04'::timestamptz)::text event");
    expect(Date.parse(tuesday.rows[0]?.event ?? "")).toBe(Date.parse("2026-12-22T16:00:00Z"));
    const late = await db.query<{ event: string }>("SELECT faction_tour_event('2026-12-22T20:05:00+04'::timestamptz)::text event");
    expect(Date.parse(late.rows[0]?.event ?? "")).toBe(Date.parse("2026-12-23T16:00:00Z"));
    const result = await db.query<{ event: string }>("SELECT faction_tour_event('2026-12-20T08:30:00+04'::timestamptz)::text event");
    expect(Date.parse(result.rows[0]?.event ?? "")).toBe(Date.parse("2026-12-20T16:00:00Z"));
  });
  it("enforces today’s hour before charging", async () => {
    await db.exec("UPDATE player_presence SET today_seconds=3599 WHERE user_id=auth.uid()");
    await expect(db.exec("SELECT faction_tour_buy()")).rejects.toThrow(/1 saat/);
    expect((await db.query<{ gold: number }>("SELECT gold FROM profiles WHERE id=auth.uid()")).rows[0]?.gold).toBe(100000);
    await db.exec("UPDATE player_presence SET today_seconds=3600,today_date=today_date-1 WHERE user_id=auth.uid()");
    await expect(db.exec("SELECT faction_tour_buy()")).rejects.toThrow(/1 saat/);
    await db.exec("UPDATE player_presence SET today_date=('2026-12-22T08:00:00Z'::timestamptz AT TIME ZONE 'Asia/Baku')::date WHERE user_id=auth.uid()");
    await db.exec("SELECT faction_tour_buy()");
    expect((await db.query<{ gold: number }>("SELECT gold FROM profiles WHERE id=auth.uid()")).rows[0]?.gold).toBe(80000);
  });
  it("creates two teams and pays the winning faction once", async () => {
    await db.exec(`INSERT INTO faction_tickets(event_at,user_id,paid,entered_at) SELECT now()-interval '10 minutes',id,20000,now()-interval '9 minutes' FROM profiles;
      SELECT faction_tour_start(now()-interval '10 minutes');`);
    const teams = await db.query<{ team: number; user_id: string }>("SELECT team,user_id FROM pvp_members ORDER BY team");
    expect(teams.rows).toEqual([{ team: 0, user_id: human }, { team: 1, user_id: vampire }]);
    await db.exec("UPDATE pvp_battles SET status='finished',winner=0; UPDATE pvp_battles SET status='finished';");
    const rewards = await db.query<{ id: string; gold: number; brilliant: number; exp: number }>("SELECT id,gold,brilliant,exp FROM profiles ORDER BY id");
    expect(rewards.rows).toEqual([{ id: human, gold: 150000, brilliant: 7, exp: 1000 }, { id: vampire, gold: 100000, brilliant: 0, exp: 0 }]);
  });
  it("enrols every ticket holder without a join step and cancels their other fights", async () => {
    const old = "20000000-0000-4000-8000-000000000001";
    await db.query("INSERT INTO mob_battles(user_id,status) VALUES($1,'active')", [human]);
    await db.query("INSERT INTO pvp_battles(id,attacker_id,defender_id,is_group) VALUES($1,$2,$3,false)", [old, human, vampire]);
    await db.query("INSERT INTO pvp_members(battle_id,user_id,team) VALUES($1,$2,0)", [old, human]);
    await db.exec(`INSERT INTO faction_tickets(event_at,user_id,paid) SELECT now()-interval '10 minutes',id,20000 FROM profiles;
      SELECT faction_tour_start(now()-interval '10 minutes');`);
    expect((await db.query("SELECT 1 FROM mob_battles")).rows).toHaveLength(0);
    const cancelled = await db.query<{ status: string; winner: number | null }>("SELECT status,winner FROM pvp_battles WHERE id=$1", [old]);
    expect(cancelled.rows[0]).toEqual({ status: "finished", winner: null });
    const members = await db.query("SELECT 1 FROM pvp_members m JOIN faction_tournaments f ON f.battle_id=m.battle_id WHERE f.status='active' AND m.active");
    expect(members.rows).toHaveLength(2);
    expect((await db.query<{ gold: number }>("SELECT gold FROM profiles WHERE id=auth.uid()")).rows[0]?.gold).toBe(100000);
  });
  it("refunds a missing-side event", async () => {
    await db.exec(`INSERT INTO faction_tickets(event_at,user_id,paid) VALUES(now()-interval '10 minutes','${human}',20000);
      SELECT faction_tour_start(now()-interval '10 minutes');`);
    expect((await db.query<{ gold: number }>("SELECT gold FROM profiles WHERE id=auth.uid()")).rows[0]?.gold).toBe(120000);
    expect((await db.query("SELECT id FROM pvp_battles")).rows).toHaveLength(0);
  });
  it("denies player balance writes and anonymous ticket purchases", async () => {
    await db.exec("SET ROLE authenticated");
    await expect(db.exec("UPDATE profiles SET gold=999999")).rejects.toThrow(/permission denied/);
    await expect(db.exec("INSERT INTO faction_tickets DEFAULT VALUES")).rejects.toThrow(/permission denied/);
    await db.exec("RESET ROLE; SET ROLE anon");
    await expect(db.exec("SELECT faction_tour_buy()")).rejects.toThrow(/permission denied/);
    await db.exec("RESET ROLE");
  });
});