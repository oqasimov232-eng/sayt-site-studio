import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";
const db = new PGlite();
const a="10000000-0000-4000-8000-000000000001", b="10000000-0000-4000-8000-000000000002", c="10000000-0000-4000-8000-000000000003";
async function asUser(id:string) { await db.query("select set_config('test.user',$1,false)",[id]); }
async function action(name:string,args:string="") { const r=await db.query<{result:{battle:string}}>(`select pvp_action('${name}'${args}) result`); return r.rows[0]?.result.battle ?? ""; }
describe("PvP SQL in isolated PostgreSQL", () => {
  beforeAll(async () => {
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
  },30000);
  afterAll(async()=>db.close());
  beforeEach(async()=>{
    await db.exec(`TRUNCATE pvp_chat_messages,pvp_invitations,pvp_members,pvp_battles,system_messages,profiles,player_presence,mob_battles,dragon_members,zombie_members CASCADE;
      INSERT INTO profiles(id,login,side,level) VALUES ('${a}','A','insan',5),('${b}','B','vampir',5),('${c}','C','insan',6);
      INSERT INTO player_presence VALUES('${c}',now());`);
    await asUser(a);
  });
  it.each([[1,5000,3600],[3,50000,10800],[24,50000,86400]])("charges %i-hour protection in gold and sets duration",async(hours,cost,seconds)=>{
    await db.query("select shield_action('buy',$1)",[hours]);
    const r=await db.query<{gold:number;seconds:number}>(`select gold,extract(epoch from shield_until-now())::int seconds from profiles where id='${a}'`);
    expect(r.rows[0]?.gold).toBe(200000-cost); expect(r.rows[0]?.seconds).toBe(seconds);
  });
  it.each([[30,10000],[10,50000],[0,100000]])("sets %i minutes remaining, not a subtraction",async(minutes,cost)=>{
    await db.exec(`UPDATE profiles SET shield_until=now()+interval '3 hours' WHERE id='${a}'`);
    await db.query("select shield_action('open',$1)",[minutes]);
    const r=await db.query<{gold:number;seconds:number}>(`select gold,extract(epoch from shield_until-now())::int seconds from profiles where id='${a}'`);
    expect(r.rows[0]?.gold).toBe(200000-cost); expect(r.rows[0]?.seconds).toBe(minutes*60);
  });
  it("cannot attack a shielded opponent",async()=>{
    await db.exec(`UPDATE profiles SET shield_until=now()+interval '1 hour' WHERE id='${b}'`);
    await expect(action("start",`,_target=>'${b}'`)).rejects.toThrow(/Qalxan/);
  });
  it("cannot enter another room or buy a shield during combat",async()=>{
    await action("start",`,_target=>'${b}'`);
    await expect(action("start",`,_target=>'${c}'`)).rejects.toThrow(/döyüşdədir/);
    await expect(db.query("select shield_action('buy',1)")).rejects.toThrow(/Döyüş zamanı/);
    await expect(db.exec(`INSERT INTO mob_battles(user_id,status) VALUES('${a}','active')`)).rejects.toThrow(/döyüş bitməlidir/);
  });
  it("hides opponent choices and rejects replayed round submissions",async()=>{
    const id=await action("start",`,_target=>'${b}'`);
    await action("hit",`,_battle=>'${id}',_attack=>0,_defend=>2,_round=>1`);
    await expect(action("hit",`,_battle=>'${id}',_attack=>0,_defend=>2,_round=>1`)).rejects.toThrow(/artıq seçim/);
    await asUser(b);
    const r=await db.query<{data:{members:{user_id:string;attack:number|null}[]}}>(`select pvp_read('${id}') data`);
    expect(r.rows[0]?.data.members.find(m=>m.user_id===a)?.attack).toBeNull();
    await action("hit",`,_battle=>'${id}',_attack=>0,_defend=>2,_round=>1`);
    const hp=await db.query<{hp:number}>(`select hp from pvp_members where battle_id='${id}'`);
    expect(hp.rows.map(m=>m.hp)).toEqual([40,40]);
  });
  it.each([["vampir",4],["insan",1]])("settles %s opponent Rank only once and releases both players",async(side,reward)=>{
    await db.query(`UPDATE profiles SET side=$1 WHERE id='${b}'`,[side]);
    const id=await action("start",`,_target=>'${b}'`);
    await action("hit",`,_battle=>'${id}',_attack=>0,_defend=>2,_round=>1`);
    await db.exec(`UPDATE pvp_battles SET deadline=now()-interval '1 second' WHERE id='${id}'`);
    await db.query(`select pvp_read('${id}')`); await db.query(`select pvp_read('${id}')`);
    const r=await db.query<{rank_points:number;wins:number}>(`select rank_points,wins from profiles where id='${a}'`);
    expect(r.rows[0]).toEqual({rank_points:reward,wins:1});
    const active=await db.query<{count:number}>("select count(*)::int count from pvp_members where active"); expect(active.rows[0]?.count).toBe(0);
  });
  it("accepts same-side level +1 help and confines the helper",async()=>{
    const id=await action("start",`,_target=>'${b}'`);
    await action("invite",`,_battle=>'${id}',_target=>'${c}'`);
    const inv=await db.query<{id:string}>("select id from pvp_invitations"); await asUser(c);
    await action("accept",`,_invitation=>'${inv.rows[0]?.id}'`);
    const r=await db.query<{active:string}>(`select pvp_current('${c}') active`); expect(r.rows[0]?.active).toBe(id);
  });
  it("resolves both final blows like mob combat instead of favoring the first UUID",async()=>{
    const id=await action("start",`,_target=>'${b}'`);
    await db.exec(`UPDATE pvp_members SET hp=5 WHERE battle_id='${id}'`);
    await action("hit",`,_battle=>'${id}',_attack=>0,_defend=>2,_round=>1`);
    await asUser(b); await action("hit",`,_battle=>'${id}',_attack=>0,_defend=>2,_round=>1`);
    const r=await db.query<{status:string;winner:number|null}>(`select status,winner from pvp_battles where id='${id}'`);
    expect(r.rows[0]).toEqual({status:"finished",winner:null});
  });
  it("permits reads but no direct player updates or anonymous reads",async()=>{
    const r=await db.query<{read:boolean;write:boolean;anon:boolean}>("select has_table_privilege('authenticated','pvp_members','SELECT') read,has_table_privilege('authenticated','pvp_members','UPDATE') write,has_table_privilege('anon','pvp_members','SELECT') anon");
    expect(r.rows[0]).toEqual({read:true,write:false,anon:false});
  });
  it("rejects wrong-side and level +2 helpers",async()=>{
    const id=await action("start",`,_target=>'${b}'`);
    await db.exec(`UPDATE profiles SET level=7 WHERE id='${c}'`);
    await expect(action("invite",`,_battle=>'${id}',_target=>'${c}'`)).rejects.toThrow(/köməkçi/);
    await db.exec(`UPDATE profiles SET level=5,side='vampir' WHERE id='${c}'`);
    await expect(action("invite",`,_battle=>'${id}',_target=>'${c}'`)).rejects.toThrow(/köməkçi/);
  });
  it("prevents nonparticipants reading battle data and anonymous mutation",async()=>{
    const id=await action("start",`,_target=>'${b}'`); await asUser(c);
    await expect(db.query(`select pvp_read('${id}')`)).rejects.toThrow(/sizin deyil/);
    const r=await db.query<{allowed:boolean}>("select has_function_privilege('anon','public.pvp_action(text,uuid,uuid,uuid,integer,integer,integer)','execute') allowed"); expect(r.rows[0]?.allowed).toBe(false);
  });
  it.each([2,-2])("permits a level difference of %i",async(delta)=>{
    await db.query(`UPDATE profiles SET level=$1 WHERE id='${b}'`,[5+delta]);
    expect(await action("start",`,_target=>'${b}'`)).not.toBe("");
  });
  it.each([3,-3])("rejects level difference %i before creating any room, membership or notice",async(delta)=>{
    await db.query(`UPDATE profiles SET level=$1 WHERE id='${b}'`,[5+delta]);
    await expect(action("start",`,_target=>'${b}'`)).rejects.toThrow(/Səviyyə fərqi 2-dən çoxdur/);
    const r=await db.query<{battles:number;members:number;notices:number}>("select (select count(*)::int from pvp_battles) battles,(select count(*)::int from pvp_members) members,(select count(*)::int from system_messages) notices");
    expect(r.rows[0]).toEqual({battles:0,members:0,notices:0});
  });
  it("rejects mob-combat targets and replaces their profile action with the exact live mob",async()=>{
    await db.exec(`INSERT INTO game_mobs VALUES('20000000-0000-4000-8000-000000000001','Vampir mob',5) ON CONFLICT DO NOTHING;
      INSERT INTO mob_battles(user_id,status,mob_id,mob_hp,mob_max) VALUES('${b}','active','20000000-0000-4000-8000-000000000001',35,50);`);
    await expect(action("start",`,_target=>'${b}'`)).rejects.toThrow(/başqa döyüşdədir/);
    const r=await db.query<{data:{mob:{name:string;hp:number;max_hp:number}}}>(`select shield_status('${b}') data`);
    expect(r.rows[0]?.data.mob).toMatchObject({name:"Vampir mob",hp:35,max_hp:50});
    const count=await db.query<{count:number}>("select count(*)::int count from pvp_battles"); expect(count.rows[0]?.count).toBe(0);
  });
  it("shows both live PvP combatants to arena viewers without exposing tactical selections",async()=>{
    const id=await action("start",`,_target=>'${b}'`);
    await action("hit",`,_battle=>'${id}',_attack=>0,_defend=>2,_round=>1`);
    await asUser(c);
    const r=await db.query<{data:{id:string;members:{login:string;team:number;attack?:number}[]}[]}>("select pvp_arena_read() data");
    expect(r.rows[0]?.data[0]?.id).toBe(id);
    expect(r.rows[0]?.data[0]?.members.map(m=>[m.login,m.team])).toEqual([["A",0],["B",1]]);
    expect(r.rows[0]?.data[0]?.members.some(m=>Object.hasOwn(m,"attack"))).toBe(false);
    const profile=await db.query<{data:{duel:{id:string;opponents:{login:string}[]}}}>(`select shield_status('${a}') data`);
    expect(profile.rows[0]?.data.duel.opponents[0]?.login).toBe("B");
    await db.query(`select pvp_finish('${id}',0)`);
    const finished=await db.query<{data:unknown[]}>("select pvp_arena_read() data"); expect(finished.rows[0]?.data).toEqual([]);
  });
  it("only active participants can send room messages",async()=>{
    const id=await action("start",`,_target=>'${b}'`);
    await db.query(`select pvp_chat_send('${id}','Salam')`);
    const sent=await db.query<{body:string}>("select body from pvp_chat_messages"); expect(sent.rows[0]?.body).toBe("Salam");
    await asUser(c); await expect(db.query(`select pvp_chat_send('${id}','Gizli')`)).rejects.toThrow(/icazəniz yoxdur/);
    await asUser(a); await db.query(`select pvp_finish('${id}',0)`);
    await expect(db.query(`select pvp_chat_send('${id}','Sonra')`)).rejects.toThrow(/icazəniz yoxdur/);
  });
});