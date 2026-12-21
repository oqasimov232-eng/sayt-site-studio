import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";
const db = new PGlite();
const a="10000000-0000-4000-8000-000000000001", b="10000000-0000-4000-8000-000000000002", c="10000000-0000-4000-8000-000000000003";
async function asUser(id:string) { await db.query("select set_config('test.user',$1,false)",[id]); }
async function action(name:string,args:string="") { const r=await db.query<{result:{battle:string}}>(`select pvp_action('${name}'${args}) result`); return r.rows[0]?.result.battle ?? ""; }
describe("PvP handover and return protection in isolated PostgreSQL", () => {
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
    await db.exec(readFileSync("drizzle/migrations/0071_pvp_single_fighter_go_handover.sql","utf8"));
    await db.exec(readFileSync("drizzle/migrations/0076_pvp_offline_protection.sql","utf8"));
    await db.exec(readFileSync("drizzle/migrations/0082_profile_duels.sql","utf8"));
    await db.exec(`ALTER TABLE mob_battles ADD COLUMN player_hp integer, ADD COLUMN player_max integer;
      ALTER TABLE pvp_battles ADD COLUMN is_group boolean DEFAULT false;
      ALTER TABLE pvp_members ADD COLUMN dead_hp integer;
      CREATE TABLE vip_castle_runs(id uuid PRIMARY KEY,user_id uuid,level integer,started_at timestamptz,finishes_at timestamptz,claimed_at timestamptz);
      CREATE TABLE dragon_groups(id uuid PRIMARY KEY);
      CREATE TABLE dragon_chat(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),group_id uuid,user_id uuid,body text,created_at timestamptz DEFAULT now());
      CREATE OR REPLACE FUNCTION assert_game_access() RETURNS void LANGUAGE plpgsql AS $$ BEGIN END $$;
      CREATE FUNCTION dragon_read(_group uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN coalesce((SELECT jsonb_agg(to_jsonb(c)) FROM (SELECT c.id,c.body,c.created_at FROM dragon_chat c WHERE c.group_id=_group ORDER BY c.created_at DESC LIMIT 50)c),'[]'::jsonb); END $$;
      CREATE FUNCTION dragon_action(_action text,_group uuid DEFAULT NULL,_name text DEFAULT '',_direction integer DEFAULT NULL,_version integer DEFAULT NULL,_body text DEFAULT '',_target uuid DEFAULT NULL,_box integer DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql AS $$
      DECLARE uid uuid:=auth.uid(); chat_id uuid; g dragon_groups;
      BEGIN
       IF _action='chat' THEN
        SELECT * INTO g FROM dragon_groups WHERE id=_group;
        INSERT INTO dragon_chat(group_id,user_id,body) VALUES(g.id,uid,btrim(_body)) RETURNING id INTO chat_id;
        RETURN jsonb_build_object('message',CASE WHEN chat_id IS NULL THEN 'Mesaj göndərilmədi: çat qaydası pozuldu.' ELSE 'Mesaj göndərildi.' END);
       END IF;
       RETURN '{}'::jsonb;
      END $$;`);
    await db.exec(readFileSync("drizzle/migrations/0153_arena_vip_spectating_and_direct_assistance.sql","utf8"));
    await db.exec(readFileSync("drizzle/migrations/0138_pvp_go_resets_round_timer.sql","utf8"));
    await db.exec(readFileSync("drizzle/migrations/0139_pvp_timeout_keep_hp.sql","utf8"));
    await db.exec(readFileSync("drizzle/migrations/0163_pvp_handover_and_return_protection.sql","utf8"));
    await db.exec(readFileSync("drizzle/migrations/0164_pvp_timeout_opponent_snapshot.sql","utf8"));
    await db.exec(readFileSync("drizzle/migrations/0169_pvp_dead_captain_go.sql","utf8"));
    await db.exec(readFileSync("drizzle/migrations/0171_pvp_captain_return_and_living_team_assist.sql","utf8"));
    await db.exec(readFileSync("drizzle/migrations/0180_pvp_shared_principal_help_levels.sql","utf8"));
    await db.exec("CREATE OR REPLACE FUNCTION public.duel_accepting(uuid,uuid) RETURNS boolean LANGUAGE sql AS 'select false'");
    await db.exec(readFileSync("drizzle/migrations/0202_pvp_go_leader_only.sql","utf8"));
    await db.exec(`ALTER TABLE profiles ADD COLUMN exp integer DEFAULT 0, ADD COLUMN vip_until timestamptz;
      CREATE TABLE level_checks(user_id uuid);
      CREATE FUNCTION apply_level_up(uuid) RETURNS integer LANGUAGE plpgsql AS $$ BEGIN INSERT INTO level_checks VALUES($1); RETURN 5; END $$;`);
    await db.exec(readFileSync("drizzle/migrations/0235_pvp_final_fighters_and_opposite_exp.sql","utf8"));
  },30000);
  afterAll(async()=>db.close());
  beforeEach(async()=>{
    await db.exec(`TRUNCATE level_checks,duel_requests,pvp_chat_messages,pvp_invitations,pvp_members,pvp_battles,system_messages,profiles,player_presence,mob_battles,dragon_members,zombie_members,vip_castle_runs,dragon_chat,dragon_groups CASCADE;
      INSERT INTO profiles(id,login,side,level) VALUES ('${a}','A','insan',5),('${b}','B','vampir',5),('${c}','C','insan',6);
      INSERT INTO player_presence VALUES('${a}',now()),('${b}',now()),('${c}',now());`);
    await asUser(a);
  });

  it.each([false,true])("pays opposite-side winners once, including VIP helpers (group=%s)",async group=>{
    const id=await helperBattle(group);
    await db.query("update profiles set vip_until=now()+interval '1 day' where id=$1",[c]);
    await db.query("select pvp_finish($1,0)",[id]);
    await db.query("select pvp_finish($1,0)",[id]);
    const result=await db.query<{id:string;exp:number}>("select id,exp from profiles order by id");
    expect(result.rows).toEqual([{id:a,exp:30},{id:b,exp:0},{id:c,exp:60}]);
    const levels=await db.query<{user_id:string}>("select user_id from level_checks order by user_id");
    expect(levels.rows.map(r=>r.user_id)).toEqual([a,c]);
  });
  it.each(["same","duel","draw"])("does not pay experience for %s",async kind=>{
    const id=await helperBattle();
    if(kind==="same")await db.query("update profiles set side='insan'");
    if(kind==="duel")await db.query("update pvp_battles set is_duel=true where id=$1",[id]);
    await db.query("select pvp_finish($1,$2)",[id,kind==="draw"?null:0]);
    const result=await db.query<{total:number}>("select sum(exp)::int total from profiles");
    expect(result.rows[0]?.total).toBe(0);
  });
  it.each([false,true])("keeps both final swords, including a defeated fighter (duel=%s)",async duel=>{
    const id=await helperBattle();
    await db.query("update pvp_battles set is_duel=$2,deadline=now()-interval '1 second' where id=$1",[id,duel]);
    await db.query("update pvp_members set hp=0 where battle_id=$1 and user_id=$2",[id,c]);
    await db.query("update pvp_members set attack=0,defend=2 where battle_id=$1 and user_id=$2",[id,a]);
    await db.query("select pvp_resolve($1)",[id]);
    const result=await db.query<{user_id:string;fighting:boolean;active:boolean;hp:number}>("select user_id,fighting,active,hp from pvp_members where battle_id=$1 order by user_id",[id]);
    expect(result.rows).toEqual([{user_id:a,fighting:true,active:false,hp:50},{user_id:b,fighting:true,active:false,hp:0},{user_id:c,fighting:false,active:false,hp:0}]);
  });

  async function helperBattle(group = false) {
    const id = await action("start", `,_target=>'${b}'`);
    await action("invite", `,_battle=>'${id}',_target=>'${c}'`);
    const invitation = await db.query<{id:string}>("select id from pvp_invitations");
    await asUser(c); await action("accept", `,_invitation=>'${invitation.rows[0]?.id}'`); await asUser(a);
    if (group) await db.query("update pvp_battles set is_group=true where id=$1", [id]);
    return id;
  }
  it.each([[9,10],[10,9]])("lists, invites and accepts level 11 for both sides of %i vs %i", async (attacker, defender) => {
    await db.query("update profiles set level=case when id=$1 then $2::integer else $3::integer end where id in($1,$4)", [a,attacker,defender,b]);
    const id = await action("start", `,_target=>'${b}'`);
    for (const principal of [a,b]) {
      await db.query("update profiles set side=(select side from profiles where id=$1),level=11 where id=$2", [principal,c]);
      await asUser(principal);
      const read = await db.query<{data:{candidates:{id:string}[]}}>("select pvp_read($1) data", [id]);
      expect(read.rows[0]?.data.candidates.map(x=>x.id)).toContain(c);
      await action("invite", `,_battle=>'${id}',_target=>'${c}'`);
      const inv = await db.query<{id:string}>("select id from pvp_invitations where recipient_id=$1",[c]);
      await asUser(c);
      await action("accept", `,_invitation=>'${inv.rows[0]?.id}'`);
      const member = await db.query<{team:number;fighting:boolean}>("select team,fighting from pvp_members where battle_id=$1 and user_id=$2",[id,c]);
      expect(member.rows[0]).toEqual({team:principal===a?0:1,fighting:false});
      await db.query("delete from pvp_members where user_id=$1;",[c]);
      await db.query("delete from pvp_invitations where recipient_id=$1",[c]);
    }
  });
  it.each([a,b])("allows direct level-11 help to principal %s without expanding the range", async principal => {
    await db.exec(`UPDATE profiles SET level=9 WHERE id='${a}'; UPDATE profiles SET level=10 WHERE id='${b}';`);
    const id=await action("start", `,_target=>'${b}'`);
    await db.query("update profiles set side=(select side from profiles where id=$1),level=11 where id=$2",[principal,c]);
    await asUser(c); await db.query("select pvp_assist_join($1,$2)",[id,principal]);
    const r=await db.query<{team:number}>("select team from pvp_members where battle_id=$1 and user_id=$2",[id,c]);
    expect(r.rows[0]?.team).toBe(principal===a?0:1);
    const d="10000000-0000-4000-8000-000000000004";
    await db.query("insert into profiles(id,login,side,level) select $1,'D',side,12 from profiles where id=$2",[d,principal]);
    await asUser(principal);
    await expect(action("invite", `,_battle=>'${id}',_target=>'${d}'`)).rejects.toThrow("Uyğun köməkçi deyil");
    await asUser(d);
    await expect(db.query("select pvp_assist_join($1,$2)",[id,principal])).rejects.toThrow(/səviyyə/);
  });
  it.each([7,12])("rejects level %i in list, invitation, acceptance and direct help", async level => {
    await db.exec(`UPDATE profiles SET level=9 WHERE id='${a}'; UPDATE profiles SET level=10 WHERE id='${b}';`);
    const id=await action("start", `,_target=>'${b}'`);
    await db.query("update profiles set level=$1 where id=$2",[level,c]);
    const read=await db.query<{data:{candidates:{id:string}[]}}>("select pvp_read($1) data",[id]);
    expect(read.rows[0]?.data.candidates.map(x=>x.id)).not.toContain(c);
    await expect(action("invite", `,_battle=>'${id}',_target=>'${c}'`)).rejects.toThrow("Uyğun köməkçi deyil");
    await db.query("insert into pvp_invitations(battle_id,sender_id,recipient_id,team) values($1,$2,$3,0)",[id,a,c]);
    const inv=await db.query<{id:string}>("select id from pvp_invitations where recipient_id=$1",[c]);
    await asUser(c);
    await expect(action("accept", `,_invitation=>'${inv.rows[0]?.id}'`)).rejects.toThrow("Döyüşə qoşulmaq mümkün deyil");
    await expect(db.query("select pvp_assist_join($1,$2)",[id,a])).rejects.toThrow(/səviyyə/);
  });
  it("lets a dead captain send a living helper in, but not a dead helper", async () => {
    const id = await helperBattle();
    const d = "10000000-0000-4000-8000-000000000004";
    await db.exec(`INSERT INTO profiles(id,login,side,level) VALUES ('${d}','D','insan',5);
      INSERT INTO pvp_members(battle_id,user_id,team,hp,max_hp,stats) SELECT battle_id,'${d}',team,hp,max_hp,stats FROM pvp_members WHERE user_id='${c}';
      UPDATE pvp_members SET hp=0,fighting=false WHERE user_id='${a}'; UPDATE pvp_members SET fighting=true WHERE user_id='${c}';`);
    await action("go", `,_battle=>'${id}',_target=>'${d}'`);
    const rows = await db.query<{user_id:string;fighting:boolean}>("select user_id,fighting from pvp_members where battle_id=$1 and team=0 order by user_id", [id]);
    expect(rows.rows).toEqual([{user_id:a,fighting:false},{user_id:c,fighting:false},{user_id:d,fighting:true}]);
    await db.exec(`UPDATE pvp_members SET hp=0 WHERE user_id='${c}'; UPDATE pvp_members SET switched_at=NULL;`);
    await asUser(c);
    await expect(action("go", `,_battle=>'${id}',_target=>'${a}'`)).rejects.toThrow("Döyüşdə iştirak etmirsiniz");
  });
  it.each([false,true])("allows post-hit handover for group=%s and clears only replaced choices", async group => {
    const id = await helperBattle(group);
    await action("hit", `,_battle=>'${id}',_attack=>0,_defend=>2,_round=>1`);
    await action("go", `,_battle=>'${id}',_target=>'${c}'`);
    const members = await db.query<{user_id:string;fighting:boolean;attack:number|null;defend:number|null}>("select user_id,fighting,attack,defend from pvp_members where battle_id=$1 order by user_id", [id]);
    expect(members.rows).toEqual([
      {user_id:a,fighting:false,attack:null,defend:null},
      {user_id:b,fighting:true,attack:null,defend:null},
      {user_id:c,fighting:true,attack:null,defend:null},
    ]);
    await asUser(c); await action("hit", `,_battle=>'${id}',_attack=>1,_defend=>3,_round=>1`);
    await asUser(b); await action("hit", `,_battle=>'${id}',_attack=>2,_defend=>0,_round=>1`);
    const round = await db.query<{round:number}>("select round from pvp_battles where id=$1", [id]);
    expect(round.rows[0]?.round).toBe(2);
  });
  it("preserves the 60-second handover limit after a selected hit", async () => {
    const id = await helperBattle();
    await action("go", `,_battle=>'${id}',_target=>'${c}'`);
    await asUser(c); await action("hit", `,_battle=>'${id}',_attack=>0,_defend=>2,_round=>1`);
    await asUser(a);
    await expect(action("go", `,_battle=>'${id}',_target=>'${a}'`)).rejects.toThrow(/1 dəqiqə/);
  });
  it.each([false,true])("gives Go to the leader only and clears the rival's stale choice for group=%s", async group => {
    const id = await helperBattle(group);
    await action("go", `,_battle=>'${id}',_target=>'${c}'`);
    await db.exec(`UPDATE pvp_members SET switched_at=NULL WHERE battle_id='${id}'`);
    await asUser(c);
    await expect(action("go", `,_battle=>'${id}',_target=>'${a}'`)).rejects.toThrow(/icazəniz yoxdur/);
    await asUser(b); await action("hit", `,_battle=>'${id}',_attack=>0,_defend=>2,_round=>1`);
    await asUser(a); await action("go", `,_battle=>'${id}',_target=>'${a}'`);
    const rows = await db.query<{user_id:string;fighting:boolean;attack:number|null;defend:number|null}>("select user_id,fighting,attack,defend from pvp_members where battle_id=$1 order by user_id", [id]);
    expect(rows.rows).toEqual([
      {user_id:a,fighting:true,attack:null,defend:null},
      {user_id:b,fighting:true,attack:null,defend:null},
      {user_id:c,fighting:false,attack:null,defend:null},
    ]);
  });
  it("rejects Go in duel even after a selected hit", async () => {
    const id = await helperBattle();
    await db.query("update pvp_battles set is_duel=true where id=$1", [id]);
    await action("hit", `,_battle=>'${id}',_attack=>0,_defend=>2,_round=>1`);
    await expect(action("go", `,_battle=>'${id}',_target=>'${c}'`)).rejects.toThrow(/Duelə köməkçi/);
  });
  it.each(["attack","duel","group"])("retains absent %s combat until real return, blocks both entry actions", async kind => {
    const id = await action("start", `,_target=>'${b}'`);
    await db.query("update pvp_battles set is_duel=$2,is_group=$3 where id=$1", [id,kind==="duel",kind==="group"]);
    await action("hit", `,_battle=>'${id}',_attack=>0,_defend=>2,_round=>1`);
    await db.query("update pvp_battles set deadline=now()-interval '1 second' where id=$1", [id]);
    await db.query("update player_presence set last_seen=now()-interval '2 seconds' where user_id=$1", [b]);
    await db.query("select pvp_read($1)", [id]);
    const read = () => db.query<{data:{duel:{id:string;finished:boolean;player:{login:string};opponents:{login:string}[]}|null}}>("select shield_status($1) data", [b]);
    const profile = await read();
    expect(profile.rows[0]?.data.duel).toMatchObject({id,finished:true,player:{login:"B"},opponents:[{login:"A"}]});
    const timed = await db.query<{timed:boolean}>("select timed_out_at is not null timed from pvp_members where battle_id=$1 and user_id=$2", [id,b]);
    expect(timed.rows[0]?.timed).toBe(true);
    await expect(action("start", `,_target=>'${b}'`)).rejects.toThrow(/qayıdana qədər/);
    await expect(db.query("select duel_action('send',_target=>$1)",[b])).rejects.toThrow(/qayıtmayıb/);
    await db.query("update player_presence set last_seen=now() where user_id=$1", [b]);
    expect((await read()).rows[0]?.data.duel).toBeNull();
    expect(await action("start", `,_target=>'${b}'`)).not.toBe("");
  });
  it("protects a timed-out attacker, not only the defender", async () => {
    const id = await action("start", `,_target=>'${b}'`);
    await asUser(b); await action("hit", `,_battle=>'${id}',_attack=>0,_defend=>2,_round=>1`);
    await db.query("update pvp_battles set deadline=now()-interval '1 second' where id=$1", [id]);
    await db.query("update player_presence set last_seen=now()-interval '2 seconds' where user_id=$1", [a]);
    await db.query("select pvp_read($1)", [id]);
    const r = await db.query<{data:{duel:{player:{login:string};opponents:{login:string}[]}}}>("select shield_status($1) data", [a]);
    expect(r.rows[0]?.data.duel).toMatchObject({player:{login:"A"},opponents:[{login:"B"}]});
    await expect(action("start", `,_target=>'${a}'`)).rejects.toThrow(/qayıdana qədər/);
  });
  it("does not mark a fighter who submitted their hit as timed out", async () => {
    const id = await action("start", `,_target=>'${b}'`);
    await action("hit", `,_battle=>'${id}',_attack=>0,_defend=>2,_round=>1`);
    await db.query("update pvp_battles set deadline=now()-interval '1 second' where id=$1", [id]);
    await db.query("select pvp_read($1)", [id]);
    const r = await db.query<{pending:unknown}>("select pvp_pending_return($1) pending", [a]);
    expect(r.rows[0]?.pending).toBeNull();
  });
  it("returns a living captain when the sent helper loses", async () => {
    const id = await helperBattle();
    await action("go", `,_battle=>'${id}',_target=>'${c}'`);
    await db.exec(`UPDATE pvp_members SET hp=0,fighting=false WHERE battle_id='${id}' AND user_id='${c}';
      UPDATE pvp_members SET attack=0,defend=2 WHERE battle_id='${id}' AND user_id='${b}';
      UPDATE pvp_battles SET deadline=now()-interval '1 second' WHERE id='${id}';`);
    await db.query("select pvp_resolve($1)", [id]);
    const r = await db.query<{user_id:string}>("select user_id from pvp_members where battle_id=$1 and team=0 and fighting", [id]);
    expect(r.rows[0]?.user_id).toBe(a);
  });
  it("promotes the helper directly above a dead captain, then the next one upward", async () => {
    const id = await helperBattle();
    const d = "10000000-0000-4000-8000-000000000004";
    await db.exec(`INSERT INTO profiles(id,login,side,level) VALUES ('${d}','D','insan',5);
      INSERT INTO pvp_members(battle_id,user_id,team,hp,max_hp,stats) SELECT battle_id,'${d}',team,hp,max_hp,stats FROM pvp_members WHERE battle_id='${id}' AND user_id='${c}';
      UPDATE pvp_members SET hp=0,fighting=false WHERE battle_id='${id}' AND user_id='${a}';
      UPDATE pvp_members SET attack=0,defend=2 WHERE battle_id='${id}' AND user_id='${b}';
      UPDATE pvp_battles SET deadline=now()-interval '1 second' WHERE id='${id}';`);
    await db.query("select pvp_resolve($1)", [id]);
    let r = await db.query<{user_id:string}>("select user_id from pvp_members where battle_id=$1 and team=0 and fighting", [id]);
    expect(r.rows[0]?.user_id).toBe(d);
    await db.exec(`UPDATE pvp_members SET hp=0,fighting=false WHERE battle_id='${id}' AND user_id='${d}';
      UPDATE pvp_members SET attack=0,defend=2 WHERE battle_id='${id}' AND user_id='${b}';
      UPDATE pvp_battles SET deadline=now()-interval '1 second' WHERE id='${id}';`);
    await db.query("select pvp_resolve($1)", [id]);
    r = await db.query<{user_id:string}>("select user_id from pvp_members where battle_id=$1 and team=0 and fighting", [id]);
    expect(r.rows[0]?.user_id).toBe(c);
  });
  it("allows direct help to a dead captain's side while a teammate is alive", async () => {
    const id = await helperBattle();
    const e = "10000000-0000-4000-8000-000000000005";
    await db.exec(`INSERT INTO profiles(id,login,side,level) VALUES ('${e}','E','insan',5);
      UPDATE pvp_members SET hp=0,fighting=false WHERE battle_id='${id}' AND user_id='${a}';
      UPDATE pvp_members SET fighting=true WHERE battle_id='${id}' AND user_id='${c}';`);
    await asUser(e);
    await db.query("select pvp_assist_join($1,$2)", [id,a]);
    const r = await db.query<{team:number;fighting:boolean}>("select team,fighting from pvp_members where battle_id=$1 and user_id=$2", [id,e]);
    expect(r.rows[0]).toEqual({team:0,fighting:false});
  });
  it("keeps the actual opposing group fighter rather than the rival captain", async () => {
    const id = await helperBattle(true);
    const d = "10000000-0000-4000-8000-000000000004";
    await db.query("insert into profiles(id,login,side,level) values($1,'D','vampir',5)", [d]);
    await db.query("update pvp_members set fighting=false where battle_id=$1 and user_id=$2", [id,b]);
    await db.query("insert into pvp_members(battle_id,user_id,team,hp,max_hp,stats,fighting,attack,defend) select battle_id,$2,team,hp,max_hp,stats,true,0,2 from pvp_members where battle_id=$1 and user_id=$3", [id,d,b]);
    await db.query("update pvp_battles set deadline=now()-interval '1 second' where id=$1", [id]);
    await db.query("update player_presence set last_seen=now()-interval '2 seconds' where user_id=$1", [a]);
    await db.query("select pvp_read($1)", [id]);
    await db.query("select pvp_finish($1,1)", [id]);
    const r = await db.query<{data:{opponents:{id:string;login:string}[]}}>("select pvp_pending_return($1) data", [a]);
    expect(r.rows[0]?.data.opponents).toEqual([{id:d,login:"D",side:"vampir",level:5}]);
  });
});
