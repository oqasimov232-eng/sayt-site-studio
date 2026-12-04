import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const db = new PGlite();
const tour = "10000000-0000-4000-8000-000000000001";
type Match = { id: string; p1: string; p2: string; round: number; status: string };
async function matches(round = 1) {
  return (await db.query<Match>("SELECT id,p1,p2,round,status FROM arena_matches WHERE round=$1 ORDER BY created_at,id", [round])).rows;
}
async function start(count: number) {
  await db.query(`INSERT INTO arena_tournament_players(tournament_id,user_id)
    SELECT $1,('20000000-0000-4000-8000-' || lpad(i::text,12,'0'))::uuid FROM generate_series(1,$2::integer) i`, [tour,count]);
  await db.query("SELECT arena_tour_pair($1,1)", [tour]);
  const row = (await db.query<{ opening_waiter: string | null }>("SELECT opening_waiter FROM arena_tournaments")).rows[0];
  return row?.opening_waiter ?? null;
}
async function settle(m: Match, winner = 0) {
  await db.query("SELECT arena_settle($1,$2::smallint)", [m.id,winner]);
}
async function retry() {
  return (await db.query<Match>("SELECT m.* FROM arena_matches m JOIN arena_tournaments t ON t.opening_retry_match=m.id")).rows[0];
}

describe("Royal Castle opening first-loss rematch in PostgreSQL", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.user',true),'')::uuid $$;
      CREATE TABLE arena_tournaments(id uuid PRIMARY KEY, status text DEFAULT 'joining', round integer DEFAULT 0, join_until timestamptz DEFAULT now(), champion uuid);
      CREATE TABLE arena_tournament_players(tournament_id uuid,user_id uuid,alive boolean DEFAULT true,byes integer DEFAULT 0,out_round integer,PRIMARY KEY(tournament_id,user_id));
      CREATE TABLE arena_matches(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),p1 uuid,p2 uuid,status text DEFAULT 'waiting',started_at timestamptz,finished_at timestamptz,winner uuid,tournament_id uuid,round integer,created_at timestamptz DEFAULT clock_timestamp());`);
    const old = readFileSync("drizzle/migrations/0174_arena_tournament.sql", "utf8");
    const advance = old.match(/CREATE FUNCTION public\.arena_tour_advance[\s\S]*?END \$\$;/)?.[0];
    if (!advance) throw new Error("Missing tournament progression function");
    await db.exec(advance);
    await db.exec(readFileSync("drizzle/migrations/0176_arena_opening_first_loser.sql", "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0177_arena_opening_pair_lock.sql", "utf8"));
  }, 30000);
  afterAll(async () => { await db.close(); });
  beforeEach(async () => {
    await db.exec("TRUNCATE arena_tournaments,arena_tournament_players,arena_matches CASCADE");
    await db.query("INSERT INTO arena_tournaments(id) VALUES($1)", [tour]);
  });

  it("starts 11 players with five pairs and one waiting player, not a free pass", async () => {
    const waiter = await start(11);
    const pairs = await matches();
    expect(pairs).toHaveLength(5);
    const fighters = pairs.flatMap(m => [m.p1,m.p2]);
    expect(new Set(fighters).size).toBe(10);
    expect(waiter).not.toBeNull();
    expect(fighters).not.toContain(waiter);
    expect((await db.query<{ n: number }>("SELECT sum(byes)::integer n FROM arena_tournament_players")).rows[0]?.n).toBe(0);
  });

  it("assigns only the first recorded loser even when another match was created earlier", async () => {
    const waiter = await start(11);
    const pairs = await matches();
    const first = pairs[3], later = pairs[0];
    if (!first || !later) throw new Error("Expected five pairs");
    await settle(first);
    const secondChance = await retry();
    expect(secondChance?.p1).toBe(waiter);
    expect(secondChance?.p2).toBe(first.p2);
    await settle(later);
    expect((await retry())?.id).toBe(secondChance?.id);
    expect((await matches()).length).toBe(6);
    expect((await db.query<{ alive: boolean }>("SELECT alive FROM arena_tournament_players WHERE user_id=$1",[later.p2])).rows[0]?.alive).toBe(false);
  });

  it("cannot create another second chance by resubmitting the first result", async () => {
    await start(11);
    const first = (await matches())[0];
    if (!first) throw new Error("Expected a pair");
    await settle(first);
    const id = (await retry())?.id;
    await settle(first,1);
    expect((await retry())?.id).toBe(id);
    expect(await matches()).toHaveLength(6);
  });

  it("eliminates the retry loser and waits for that battle before round two", async () => {
    await start(11);
    for (const m of await matches()) await settle(m);
    expect((await db.query<{ round: number }>("SELECT round FROM arena_tournaments")).rows[0]?.round).toBe(1);
    const rematch = await retry();
    if (!rematch) throw new Error("Expected the rematch");
    await settle(rematch);
    expect((await db.query<{ alive: boolean }>("SELECT alive FROM arena_tournament_players WHERE user_id=$1",[rematch.p2])).rows[0]?.alive).toBe(false);
    expect((await db.query<{ round: number }>("SELECT round FROM arena_tournaments")).rows[0]?.round).toBe(2);
    expect(await matches(2)).toHaveLength(3);
  });

  it("allows the first loser to win the retry and continue instead of the waiting player", async () => {
    const waiter = await start(3);
    const first = (await matches())[0];
    if (!first) throw new Error("Expected a pair");
    await settle(first);
    const rematch = await retry();
    if (!rematch) throw new Error("Expected the rematch");
    await settle(rematch,1);
    expect((await matches(2)).flatMap(m => [m.p1,m.p2])).toContain(first.p2);
    expect((await matches(2)).flatMap(m => [m.p1,m.p2])).not.toContain(waiter);
  });

  it("keeps later odd rounds' free-pass rule unchanged", async () => {
    await start(5);
    for (const m of await matches()) await settle(m);
    const rematch = await retry();
    if (!rematch) throw new Error("Expected the rematch");
    await settle(rematch);
    expect(await matches(2)).toHaveLength(1);
    expect((await db.query<{ n: number }>("SELECT sum(byes)::integer n FROM arena_tournament_players")).rows[0]?.n).toBe(1);
  });

  it("does not give a retry in an even opening", async () => {
    expect(await start(10)).toBeNull();
    for (const m of await matches()) await settle(m);
    expect(await retry()).toBeUndefined();
    expect(await matches()).toHaveLength(5);
  });

  it("records departures through the same single-use result path", async () => {
    const waiter = await start(3);
    const first = (await matches())[0];
    if (!first) throw new Error("Expected a pair");
    await db.query("SELECT set_config('test.user',$1,false)",[first.p1]);
    await db.query("SELECT arena_leave($1)",[first.id]);
    expect((await retry())?.p1).toBe(waiter);
    expect((await retry())?.p2).toBe(first.p1);
    await db.query("SELECT arena_leave($1)",[first.id]);
    expect(await matches()).toHaveLength(2);
  });

  it("denies player calls to pairing and result settlement", async () => {
    const r = await db.query<{ pair: boolean; settle: boolean; trigger: boolean }>(`SELECT
      has_function_privilege('authenticated','arena_tour_pair(uuid,integer)','EXECUTE') pair,
      has_function_privilege('authenticated','arena_settle(uuid,smallint)','EXECUTE') settle,
      has_function_privilege('authenticated','arena_tour_result()','EXECUTE') trigger`);
    expect(r.rows[0]).toEqual({ pair:false, settle:false, trigger:false });
  });
});