import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";
const db = new PGlite();
const sql = readFileSync("drizzle/migrations/0103_game_lists_invites_rewards.sql", "utf8");
const player = "10000000-0000-4000-8000-000000000001";
const enemy = "10000000-0000-4000-8000-000000000002";
beforeAll(async () => {
  await db.exec(`CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${player}'::uuid $$;
    CREATE FUNCTION assert_game_access() RETURNS void LANGUAGE sql AS $$ SELECT $$;
    CREATE TABLE profiles(id uuid,login text,level integer,side text,player_number bigint,wins integer,rank_points integer,gold integer,brilliant integer);
    CREATE TABLE pvp_members(battle_id uuid,user_id uuid,team integer);
    CREATE TABLE pvp_battles(id uuid,status text,winner integer);
    CREATE TABLE mob_battles(user_id uuid,status text,completed_at timestamptz);
    CREATE TABLE vip_castle_runs(user_id uuid,claimed_at timestamptz);
    CREATE TABLE player_presence(user_id uuid,today_date date,today_seconds integer);
    INSERT INTO profiles VALUES('${player}','Player',5,'insan',1,0,0,0,0),('${enemy}','Enemy',5,'vampir',2,0,0,0,0);`);
  const noticeStart = sql.indexOf("CREATE OR REPLACE FUNCTION public.system_notice_kind");
  const noticeEnd = sql.indexOf("UPDATE public.system_messages", noticeStart);
  await db.exec(sql.slice(noticeStart, noticeEnd));
  const rankingStart = sql.indexOf("CREATE OR REPLACE FUNCTION public.player_leaderboard");
  await db.exec(sql.slice(rankingStart));
}, 30000);
afterAll(async () => db.close());
it("only permits friendship offers and completed auction buyer/seller notices", async () => {
  const result = await db.query<{ friend: string; buyer: string; seller: string; other: string }>(`SELECT
    system_notice_kind('${enemy}', 'təklif') friend,
    system_notice_kind(null, 'Player, siz "Qılınc" eşyasını auksionda Enemy oyunçusundan 500 qızıla aldınız.') buyer,
    system_notice_kind(null, 'Enemy, siz "Qılınc" eşyasını auksionda Player oyunçusuna 500 qızıla satdınız.') seller,
    system_notice_kind(null, 'Qala dəvəti') other`);
  expect(result.rows[0]).toEqual({ friend: "friend", buyer: "auction", seller: "auction", other: "other" });
});
it("counts 450 mob wins per claimed VIP expedition on its Baku claim day only", async () => {
  await db.exec(`INSERT INTO vip_castle_runs VALUES('${player}',now()),('${player}',NULL),('${player}',now()-interval '2 days'); INSERT INTO mob_battles VALUES('${player}','won',now()),('${player}','lost',now());`);
  const result = await db.query<{ value: number }>("SELECT value FROM player_leaderboard('mobs') WHERE id=$1", [player]);
  expect(Number(result.rows[0]?.value)).toBe(451);
});
it("counts different-side PvP wins but not same-side wins or draws", async () => {
  const battle = "20000000-0000-4000-8000-000000000001";
  await db.exec(`INSERT INTO pvp_battles VALUES('${battle}','finished',0); INSERT INTO pvp_members VALUES('${battle}','${player}',0),('${battle}','${enemy}',1);`);
  const score = async () => Number((await db.query<{ value: number }>("SELECT value FROM player_leaderboard('enemies') WHERE id=$1", [player])).rows[0]?.value ?? 0);
  expect(await score()).toBe(1);
  await db.exec("UPDATE profiles SET side='insan'"); expect(await score()).toBe(0);
  await db.exec(`UPDATE profiles SET side='vampir' WHERE id='${enemy}'; UPDATE pvp_battles SET winner=NULL`); expect(await score()).toBe(0);
});