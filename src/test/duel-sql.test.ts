import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";
const db=new PGlite();
const a="10000000-0000-4000-8000-000000000001",b="10000000-0000-4000-8000-000000000002",c="10000000-0000-4000-8000-000000000003";
async function asUser(id:string){await db.query("select set_config('test.user',$1,false)",[id]);}
async function duel(action:string, request?:string){const r=await db.query<{data:{request:string;battle:string|null}}>("select duel_action($1,_target=>$2,_request=>$3) data",[action,b,request??null]);return r.rows[0]?.data;}
async function accepted(){const r=await duel("send");await asUser(b);return (await duel("accept",r?.request))?.battle;}
describe("Duel rules in isolated PostgreSQL",()=>{
 beforeAll(async()=>{
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.user',true),'')::uuid $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY,login text,side text,level int,gold int DEFAULT 200000,rank_points int DEFAULT 0,wins int DEFAULT 0,losses int DEFAULT 0,draws int DEFAULT 0);
      CREATE TABLE mob_battles(user_id uuid,status text); CREATE TABLE dragon_members(user_id uuid,active boolean); CREATE TABLE zombie_members(user_id uuid,active boolean);
      CREATE TABLE system_messages(user_id uuid,body text); CREATE TABLE player_presence(user_id uuid,last_seen timestamptz);
      CREATE FUNCTION player_battle_stats(uuid,OUT dmin int,OUT dmax int,OUT hp int,OUT def int,OUT crit int,OUT acrit int,OUT dodge int,OUT adodge int)
        RETURNS record LANGUAGE sql AS $$ SELECT 10,10,50,0,0,0,0,0 $$;`);
    await db.exec(readFileSync("drizzle/migrations/0066_pvp_shield_combat.sql","utf8"));
    await db.exec(readFileSync("drizzle/migrations/0067_pvp_read_alias_correction.sql","utf8"));
    await db.exec(readFileSync("drizzle/migrations/0068_pvp_simultaneous_hits_and_read_only_grants.sql","utf8"));
    await db.exec(`CREATE TABLE game_mobs(id uuid PRIMARY KEY,name text,level integer);
      ALTER TABLE mob_battles ADD COLUMN id uuid DEFAULT gen_random_uuid(), ADD COLUMN mob_id uuid, ADD COLUMN mob_hp integer, ADD COLUMN mob_max integer, ADD COLUMN created_at timestamptz DEFAULT now();`);
    await db.exec(readFileSync("drizzle/migrations/0069_pvp_level_limit_and_live_arena.sql","utf8"));
    await db.exec(`CREATE FUNCTION guard_communication_ban() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
      CREATE FUNCTION moderate_chat_insert() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;`);
    await db.exec(readFileSync("drizzle/migrations/0070_pvp_room_private_chat.sql","utf8"));
    await db.exec(readFileSync("drizzle/migrations/0071_pvp_single_fighter_go_handover.sql","utf8"));

    await db.exec(`ALTER TABLE profiles ADD COLUMN completed_placeholder int; ALTER TABLE pvp_battles ADD COLUMN IF NOT EXISTS completed_at timestamptz;`);
    await db.exec(readFileSync("drizzle/migrations/0076_pvp_offline_protection.sql","utf8"));
    await db.exec(readFileSync("drizzle/migrations/0082_profile_duels.sql","utf8"));
    await db.exec(readFileSync("drizzle/migrations/0083_duel_read_only_grants.sql","utf8"));
    await db.exec(readFileSync("drizzle/migrations/0189_pvp_following_rounds_60_seconds.sql","utf8"));
    await db.exec(readFileSync("drizzle/migrations/0181_pvp_block_attack_during_pending_duel.sql","utf8"));
    await db.exec(readFileSync("drizzle/migrations/0190_duel_accept_and_shield.sql","utf8"));

 },30000);
 afterAll(async()=>db.close());
 beforeEach(async()=>{
 await db.exec(`TRUNCATE duel_requests,pvp_chat_messages,pvp_invitations,pvp_members,pvp_battles,system_messages,profiles,player_presence,mob_battles,dragon_members,zombie_members CASCADE;
 INSERT INTO profiles(id,login,side,level) VALUES('${a}','A','insan',5),('${b}','B','vampir',5),('${c}','C','insan',5);
 INSERT INTO player_presence VALUES('${a}',now()),('${b}',now());`);await asUser(a);
 });
 it("creates a 180-second offer without opening combat",async()=>{
 await duel("send");const r=await db.query<{seconds:number;count:number}>("select extract(epoch from expires_at-created_at)::int seconds,(select count(*)::int from pvp_battles) count from duel_requests");expect(r.rows[0]).toEqual({seconds:180,count:0});
 });
 it.each([4,5,6])("allows opponent level %i",async(level)=>{await db.query(`update profiles set level=$1 where id='${b}'`,[level]);expect((await duel("send"))?.request).toBeTruthy();});
 it.each([3,7])("rejects opponent level %i",async(level)=>{await db.query(`update profiles set level=$1 where id='${b}'`,[level]);await expect(duel("send")).rejects.toThrow(/səviyyə fərqi/);});
 it("expires unanswered offers and cannot accept them",async()=>{const r=await duel("send");await db.exec("update duel_requests set expires_at=now()-interval '1 second'");await asUser(b);expect((await duel("accept",r?.request))?.battle).toBeNull();const count=await db.query<{n:number}>("select count(*)::int n from pvp_battles");expect(count.rows[0]?.n).toBe(0);});
 it("only the opponent can accept and duplicates are blocked",async()=>{const r=await duel("send");await expect(duel("accept",r?.request)).rejects.toThrow(/icazə/);await expect(duel("send")).rejects.toThrow(/cavab/);await asUser(c);await expect(duel("accept",r?.request)).rejects.toThrow(/tapılmadı/);});
 it("opens two fighters immediately, keeps the initial 69 seconds and uses 60 seconds from round two and rejects helpers",async()=>{const id=await accepted();const r=await db.query<{duel:boolean;seconds:number;n:number}>(`select is_duel duel,round(extract(epoch from deadline-now()))::int seconds,(select count(*)::int from pvp_members where battle_id=$1 and fighting) n from pvp_battles where id=$1`,[id]);expect(r.rows[0]).toEqual({duel:true,seconds:69,n:2});await expect(db.query("select pvp_action('invite',_battle=>$1,_target=>$2)",[id,c])).rejects.toThrow(/köməkçi/);await db.query("select pvp_action('hit',_battle=>$1,_attack=>0,_defend=>2,_round=>1)",[id]);await asUser(a);await db.query("select pvp_action('hit',_battle=>$1,_attack=>0,_defend=>2,_round=>1)",[id]);const round=await db.query<{round:number;seconds:number}>("select round,round(extract(epoch from deadline-now()))::int seconds from pvp_battles where id=$1",[id]);expect(round.rows[0]).toEqual({round:2,seconds:60});});
 it.each([["vampir",4],["insan",1]])("awards %s winner %i Rank once after opponent timeout",async(side,reward)=>{await db.query(`update profiles set side=$1 where id='${b}'`,[side]);const id=await accepted();await db.query("select pvp_action('hit',_battle=>$1,_attack=>0,_defend=>2,_round=>1)",[id]);await db.query("update pvp_battles set deadline=now()-interval '1 second' where id=$1",[id]);await db.query("select pvp_read($1)",[id]);await db.query("select pvp_read($1)",[id]);const r=await db.query<{rank_points:number;wins:number}>(`select rank_points,wins from profiles where id='${b}'`);expect(r.rows[0]).toEqual({rank_points:reward,wins:1});});
 it("opens an accepted duel against a shielded player while ordinary attacks stay blocked",async()=>{await db.exec(`update profiles set shield_until=now()+interval '1 hour' where id='${b}'`);await expect(db.query("select pvp_action('start',_target=>$1)",[b])).rejects.toThrow(/Qalxan/);const r=await duel("send");await expect(db.query("select pvp_action('start',_target=>$1)",[b])).rejects.toThrow(/Qalxan|duel/);await asUser(b);const id=(await duel("accept",r?.request))?.battle;expect(id).toBeTruthy();const s=await db.query<{duel:boolean;shield:boolean}>(`select is_duel duel,(select shield_until>now() from profiles where id='${b}') shield from pvp_battles where id=$1`,[id]);expect(s.rows[0]).toEqual({duel:true,shield:true});});
 it("keeps ordinary attacks blocked while a duel offer is unanswered",async()=>{await duel("send");await expect(db.query("select pvp_action('start',_target=>$1)",[b])).rejects.toThrow(/Cavab gözləyən duel/);await asUser(b);await expect(db.query("select pvp_action('start',_target=>$1)",[a])).rejects.toThrow(/Cavab gözləyən duel/);});
 it("denies direct player writes and anonymous calls",async()=>{const r=await db.query<{write:boolean;anon:boolean}>("select has_table_privilege('authenticated','duel_requests','INSERT') write,has_function_privilege('anon','duel_action(text,uuid,uuid)','EXECUTE') anon");expect(r.rows[0]).toEqual({write:false,anon:false});});
});
