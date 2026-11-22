import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";
const db = new PGlite();
const sql = readFileSync("drizzle/migrations/0103_game_lists_invites_rewards.sql", "utf8");
const player = "10000000-0000-4000-8000-000000000001";
const enemy = "10000000-0000-4000-8000-000000000002";
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${player}'::uuid $$;
    CREATE FUNCTION assert_game_access() RETURNS void LANGUAGE sql AS $$ SELECT $$;
    CREATE TABLE profiles(id uuid,login text,level integer,side text,player_number bigint,wins integer,rank_points integer,gold integer,brilliant integer);
    CREATE TABLE pvp_members(battle_id uuid,user_id uuid,team integer);
    CREATE TABLE pvp_battles(id uuid,status text,winner integer,completed_at timestamptz DEFAULT now());
    CREATE FUNCTION dragon_action(text,uuid,text,integer,integer,text,uuid,integer) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
    CREATE TABLE mob_battles(user_id uuid,status text,completed_at timestamptz);
    CREATE TABLE vip_castle_runs(user_id uuid,claimed_at timestamptz);
    CREATE TABLE player_presence(user_id uuid,today_date date,today_seconds integer);
    INSERT INTO profiles VALUES('${player}','Player',5,'insan',1,0,0,0,0),('${enemy}','Enemy',5,'vampir',2,0,0,0,0);`);
  const noticeStart = sql.indexOf("CREATE OR REPLACE FUNCTION public.system_notice_kind");
  const noticeEnd = sql.indexOf("UPDATE public.system_messages", noticeStart);
  await db.exec(sql.slice(noticeStart, noticeEnd));
  const rankingStart = sql.indexOf("CREATE OR REPLACE FUNCTION public.player_leaderboard");
  await db.exec(sql.slice(rankingStart));
  await db.exec(readFileSync("drizzle/migrations/0104_daily_enemy_ranking_dragon_conditional_extension.sql", "utf8"));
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
  await db.exec(`INSERT INTO pvp_battles(id,status,winner) VALUES('${battle}','finished',0); INSERT INTO pvp_members VALUES('${battle}','${player}',0),('${battle}','${enemy}',1);`);
  const score = async () => Number((await db.query<{ value: number }>("SELECT value FROM player_leaderboard('enemies') WHERE id=$1", [player])).rows[0]?.value ?? 0);
  expect(await score()).toBe(1);
  await db.exec("UPDATE profiles SET side='insan'"); expect(await score()).toBe(0);
  await db.exec(`UPDATE profiles SET side='vampir' WHERE id='${enemy}'; UPDATE pvp_battles SET winner=NULL`); expect(await score()).toBe(0);
});
it("counts enemies only between consecutive Baku midnights", async () => {
  await db.exec(`UPDATE profiles SET side=CASE WHEN id='${player}' THEN 'insan' ELSE 'vampir' END; UPDATE pvp_battles SET winner=0,completed_at=(date_trunc('day',now() AT TIME ZONE 'Asia/Baku') AT TIME ZONE 'Asia/Baku')-interval '1 second';`);
  const score = async () => Number((await db.query<{ value: number }>("SELECT value FROM player_leaderboard('enemies') WHERE id=$1", [player])).rows[0]?.value ?? 0);
  expect(await score()).toBe(0);
  await db.exec("UPDATE pvp_battles SET completed_at=date_trunc('day',now() AT TIME ZONE 'Asia/Baku') AT TIME ZONE 'Asia/Baku'");
  expect(await score()).toBe(1);
  await db.exec("UPDATE pvp_battles SET completed_at=(date_trunc('day',now() AT TIME ZONE 'Asia/Baku') AT TIME ZONE 'Asia/Baku')+interval '1 day'");
  expect(await score()).toBe(0);
});
it("enforces Dragon entry and conditional extension in SQL", async () => {
  const result = await db.query(`SELECT dragon_entry_open('2026-11-22 17:59:59+00') before_22, dragon_entry_open('2026-11-22 18:00:00+00') at_22,
    dragon_fight_open('2026-11-22 17:00:00+00',149999,'2026-11-22 18:00:00+00') below_30,
    dragon_fight_open('2026-11-22 17:00:00+00',150000,'2026-11-22 18:00:00+00') exact_30,
    dragon_fight_open('2026-11-22 17:00:00+00',1,'2026-11-22 19:00:00+00') at_23`);
  expect(result.rows[0]).toEqual({before_22:true,at_22:false,below_30:true,exact_30:false,at_23:false});
});