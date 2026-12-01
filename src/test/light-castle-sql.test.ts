import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";

const db=new PGlite();
const user="10000000-0000-4000-8000-000000000001";
describe("Light Castle movement above 900",()=>{
  beforeAll(async()=>{
    await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${user}'::uuid $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY,level integer);
      CREATE TABLE game_mobs(id uuid PRIMARY KEY,level integer);
      CREATE TABLE mob_battles(id uuid PRIMARY KEY,user_id uuid,status text);
      CREATE FUNCTION assert_game_access() RETURNS void LANGUAGE plpgsql AS $$ BEGIN END $$;
      CREATE FUNCTION start_mob_battle(uuid) RETURNS uuid LANGUAGE sql AS $$ SELECT NULL::uuid $$;`);
    const original=readFileSync("drizzle/migrations/0039_castle_of_light.sql","utf8").replace("BEGIN\n IF auth.uid()", "BEGIN PERFORM public.assert_game_access();\n IF auth.uid()");
    await db.exec(original);
    await db.exec(readFileSync("drizzle/migrations/0156_light_castle_above_900.sql","utf8"));
    await db.exec(`INSERT INTO profiles VALUES('${user}',5); INSERT INTO game_mobs VALUES('20000000-0000-4000-8000-000000000001',5);`);
  },30000);
  afterAll(async()=>db.close());
  beforeEach(async()=>{
    await db.exec(`TRUNCATE player_castles; INSERT INTO player_castles(user_id,coordinate) VALUES('${user}',900);`);
  });
  it("moves from 900 to 901 and keeps the same-level encounter",async()=>{
    const result=await db.query<{state:{coordinate:number;previous:number;mob:string}}>("SELECT castle_light_action('forward') AS state");
    expect(result.rows[0]?.state).toEqual({coordinate:901,previous:900,mob:"20000000-0000-4000-8000-000000000001",battle:null});
    const next=await db.query<{coordinate:number}>("SELECT (castle_light_action('forward')->>'coordinate')::integer coordinate");
    expect(next.rows[0]?.coordinate).toBe(902);
  });
  it("still rejects moving backwards below coordinate 1",async()=>{
    await db.exec("UPDATE player_castles SET coordinate=1");
    await expect(db.exec("SELECT castle_light_action('back')")).rejects.toThrow("Bu istiqamətə hərəkət mümkün deyil");
    await expect(db.exec("UPDATE player_castles SET coordinate=0")).rejects.toThrow("player_castles_coordinate_check");
  });
  it("preserves caller access checks and read-only player privileges",async()=>{
    const result=await db.query<{guard:boolean;can_write:boolean}>(`SELECT position('assert_game_access' IN pg_get_functiondef('castle_light_action(text)'::regprocedure))>0 guard,has_table_privilege('authenticated','player_castles','UPDATE') can_write`);
    expect(result.rows[0]?.guard).toBe(true);
    expect(result.rows[0]?.can_write).toBe(false);
  });
});