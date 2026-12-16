import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

const db = new PGlite();
const player = "10000000-0000-4000-8000-000000000001";
const room = "20000000-0000-4000-8000-000000000001";
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.user',true),'')::uuid $$;
    CREATE TABLE profiles(id uuid PRIMARY KEY,level int);
    CREATE TABLE zombie_rooms(id uuid PRIMARY KEY,status text,join_deadline timestamptz);
    CREATE TABLE zombie_members(room_id uuid,user_id uuid,points int,opened_boxes int[] DEFAULT '{}',active boolean DEFAULT false);
    CREATE TABLE zombie_invites(id uuid);
    CREATE TABLE game_items(id uuid,name text,level int,in_shop boolean,price_gold int);
    CREATE TABLE game_consumables(id uuid,name text,kind text,potion_stat text,boost_pct int);
    CREATE TABLE player_items(user_id uuid,item_id uuid,price_paid int,rarity text,stats jsonb,finder_id uuid);
    CREATE TABLE player_consumables(user_id uuid,consumable_id uuid,kind text);
    CREATE FUNCTION assert_game_access() RETURNS void LANGUAGE sql AS $$ SELECT $$;
    CREATE FUNCTION zombie_expire() RETURNS void LANGUAGE sql AS $$ SELECT $$;
    CREATE FUNCTION bag_item_count(uuid) RETURNS int LANGUAGE sql AS $$ SELECT count(*)::int FROM player_items $$;
    CREATE FUNCTION player_bag_capacity(uuid) RETURNS int LANGUAGE sql AS $$ SELECT 24 $$;
    CREATE FUNCTION roll_item_stats(game_items,text) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{"ordinary":true}'::jsonb $$;
    CREATE FUNCTION dragon_roll_50000_item_stats(jsonb) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{"strong":true}'::jsonb $$;`);
  await db.exec(readFileSync("src/test/fixtures/pre-zombie-item-boxes.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0230_zombie_item_boxes_strong_chance.sql", "utf8"));
}, 30000);
beforeEach(async () => {
  await db.exec(`TRUNCATE profiles,zombie_rooms,zombie_members,game_items,game_consumables,player_items,player_consumables;
    INSERT INTO profiles VALUES('${player}',12);
    INSERT INTO zombie_rooms(id,status) VALUES('${room}','closed');
    INSERT INTO zombie_members(room_id,user_id,points) VALUES('${room}','${player}',70000);
    INSERT INTO game_items VALUES('30000000-0000-4000-8000-000000000001','Qılınc',12,true,20000);
    INSERT INTO game_consumables VALUES('40000000-0000-4000-8000-000000000001','Qara Almaz','stone',NULL,NULL);
    SELECT set_config('test.user','${player}',false);`);
});
afterAll(() => db.close());
const open = (box: number) => db.query("SELECT zombie_action('box',_room=>$1,_box=>$2)", [room, box]);
it.each([1,2,3,4])("box %i always awards equipment, never a potion", async box => {
  await open(box);
  expect((await db.query("SELECT user_id,finder_id FROM player_items")).rows).toEqual([{user_id:player,finder_id:player}]);
  expect((await db.query("SELECT * FROM player_consumables")).rows).toHaveLength(0);
});
it("has an exact 10% special chance, below Dragon's 30%", async () => {
  const result = await db.query(`SELECT count(*) FILTER (WHERE zombie_strong_item_wins(n/10000.0))::int wins,
    zombie_strong_item_wins(0.099999) below,zombie_strong_item_wins(0.10) boundary FROM generate_series(0,9999) n`);
  expect(result.rows[0]).toEqual({wins:1000,below:true,boundary:false});
});
it.each([true,false])("50k uses the special roller only on a winning roll (%s)", async wins => {
  await db.exec(`CREATE OR REPLACE FUNCTION zombie_strong_item_wins(_roll double precision) RETURNS boolean LANGUAGE sql AS $$ SELECT ${wins} $$;`);
  await open(4);
  expect((await db.query("SELECT rarity,stats FROM player_items")).rows[0]).toEqual({rarity:"green",stats:wins ? {strong:true} : {ordinary:true}});
});
it("retains the 70k black diamond", async () => {
  await open(5);
  expect((await db.query("SELECT kind FROM player_consumables")).rows).toEqual([{kind:"stone"}]);
  expect((await db.query("SELECT * FROM player_items")).rows).toHaveLength(0);
});
it("retains points and rejects duplicate openings", async () => {
  await open(4);
  await expect(open(4)).rejects.toThrow("artıq açmısınız");
  expect((await db.query("SELECT points FROM zombie_members")).rows[0]).toEqual({points:70000});
});
it("rejects insufficient points without rewards", async () => {
  await db.exec("UPDATE zombie_members SET points=49999");
  await expect(open(4)).rejects.toThrow("Xal kifayət etmir");
  expect((await db.query("SELECT * FROM player_items")).rows).toHaveLength(0);
});