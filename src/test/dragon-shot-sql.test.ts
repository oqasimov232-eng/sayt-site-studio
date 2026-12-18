import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

const db = new PGlite();
const player = "10000000-0000-4000-8000-000000000001";
const group = "20000000-0000-4000-8000-000000000001";

beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.user',true),'')::uuid $$;
    CREATE TABLE profiles(id uuid PRIMARY KEY, login text, level integer, side text);
    CREATE TABLE game_items(id uuid, name text, level integer, price_gold integer);
    CREATE TABLE game_consumables(id uuid, name text, kind text, boost_pct integer);
    CREATE FUNCTION guard_communication_ban() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
    CREATE FUNCTION moderate_chat_insert() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
    CREATE FUNCTION assert_game_access() RETURNS void LANGUAGE sql AS $$ SELECT $$;
    CREATE FUNCTION dragon_expire_caller() RETURNS void LANGUAGE sql AS $$ SELECT $$;
    CREATE FUNCTION dragon_entry_open(timestamptz) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE FUNCTION dragon_fight_open(timestamptz,integer,timestamptz) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;`);
  const base = readFileSync("drizzle/migrations/0059_dragon_castle_always_open.sql", "utf8");
  await db.exec(base.slice(0, base.indexOf("CREATE FUNCTION public.dragon_action")));
  const previous = readFileSync("drizzle/migrations/0096_remove_global_pvp_lock_optimize_dragon_shoot.sql", "utf8");
  const start = previous.indexOf("CREATE OR REPLACE FUNCTION public.dragon_action");
  if (start < 0) throw new Error("Missing Dragon action fixture");
  await db.exec(previous.slice(start));
  await db.exec(readFileSync("drizzle/migrations/0101_dragon_immediate_versioned_shots.sql", "utf8"));
  const updates = readFileSync("drizzle/migrations/0103_game_lists_invites_rewards.sql", "utf8");
  await db.exec(updates.slice(updates.indexOf("CREATE TABLE public.dragon_invites"), updates.indexOf("ALTER TABLE public.system_messages")));
  const dragonPatch = updates.indexOf(" SELECT pg_get_functiondef('public.dragon_action");
  const patchEnd = updates.indexOf("END $migration$;", dragonPatch);
  await db.exec(`DO $migration$ DECLARE def text; changed text; BEGIN ${updates.slice(dragonPatch, patchEnd)} END $migration$;`);
  await db.exec("CREATE TABLE player_consumables(user_id uuid,consumable_id uuid,kind text);");
  await db.exec(readFileSync("drizzle/migrations/0116_dragon_shot_release_lock.sql", "utf8"));
  await db.exec("ALTER TABLE game_consumables ADD COLUMN potion_stat text;");
  const boxes = readFileSync("drizzle/migrations/0155_chat_level_three_dragon_box_potions.sql", "utf8");
  await db.exec(boxes.slice(boxes.indexOf("DO $dragon$")));
  // Apply the Dragon-only part of 0191 without unrelated mob/castle fixtures.
  await db.exec(`DO $$ DECLARE d text; BEGIN
    d:=pg_get_functiondef('dragon_action(text,uuid,text,integer,integer,text,uuid,integer)'::regprocedure);
    EXECUTE replace(d,$a$boost_pct=40 AND potion_stat<>'heal')$a$,$b$boost_pct=40 AND potion_stat NOT IN ('heal','exp'))$b$);
  END $$;`);
  await db.exec(readFileSync("drizzle/migrations/0194_dragon_light_shot_snapshot.sql", "utf8"));
  await db.exec(`ALTER TABLE game_items ADD COLUMN damage_min integer DEFAULT 0, ADD COLUMN damage_max integer DEFAULT 0,
    ADD COLUMN hp integer DEFAULT 0, ADD COLUMN defense integer DEFAULT 0, ADD COLUMN crit integer DEFAULT 0,
    ADD COLUMN anti_crit integer DEFAULT 0, ADD COLUMN dodge integer DEFAULT 0, ADD COLUMN anti_dodge integer DEFAULT 0;
    CREATE TABLE player_items(user_id uuid,item_id uuid,rarity text,stats jsonb,finder_id uuid,price_paid integer);
    CREATE FUNCTION roll_item_stats(game_items,text) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{"ordinary":true}'::jsonb $$;`);
  await db.exec(readFileSync("drizzle/migrations/0198_dragon_50000_box_complete_stats.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0199_dragon_50000_roll_json_input.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0209_dragon_direction_image.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0210_dragon_direction_text_restore.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0211_dragon_green_stone_three_percent.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0212_dragon_one_stone_per_baku_day.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0213_dragon_50000_one_strong_item_daily.sql", "utf8"));
  await db.exec("CREATE TABLE bot_suspicions(user_id uuid, note text, created_at timestamptz DEFAULT now());");
  await db.exec(readFileSync("drizzle/migrations/0214_dragon_radar_no_stone_and_25_rhythm.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0226_dragon_hidden_direction_visual_hint.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0227_dragon_written_instruction_restore.sql", "utf8"));
  const disabled = readFileSync("drizzle/migrations/0232_disable_dragon_radar_and_automatic_chat_bans.sql", "utf8");
  await db.exec(disabled.slice(disabled.indexOf("-- [dragon-radar]"), disabled.indexOf("-- [manual-moderation]")));
}, 30000);

beforeEach(async () => {
  await db.exec(`CREATE OR REPLACE FUNCTION dragon_strong_item_wins(_roll double precision) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT _roll>=0 AND _roll<0.30 $$;`);
  await db.exec(`TRUNCATE bot_suspicions,dragon_rewards,dragon_chat,dragon_members,dragon_groups,profiles CASCADE;
    INSERT INTO profiles VALUES('${player}','Test',5,'insan');
    INSERT INTO dragon_groups(id,name,leader_id) VALUES('${group}','Test','${player}');
    INSERT INTO dragon_members(group_id,user_id,direction,last_shot) VALUES('${group}','${player}',0,clock_timestamp()+interval '1 minute');
    SELECT set_config('test.user','${player}',false);`);
});
afterAll(async () => db.close());

it("accepts a shot without waiting and without reading the whole room inside the lock", async () => {
  const result = await db.query<{ result: Record<string, unknown> }>(
    "SELECT dragon_action('shoot',_group=>$1,_direction=>0,_version=>0) result", [group]);
  expect(result.rows[0]?.result["snapshot"]).toBeUndefined();
  const shot = result.rows[0]?.result["shot"] as { own: { version: number; damage: number }; group: { hp: number }; members: unknown[] };
  expect(shot.own.version).toBe(1);
  expect(shot.group.hp).toBe(500000 - shot.own.damage);
  expect(shot.members).toHaveLength(1);
  expect(Object.keys(shot).sort()).toEqual(["group", "members", "own"]);
  const own = (await db.query<{ version: number; damage: number }>("SELECT version,damage FROM dragon_members")).rows[0];
  expect(own?.version).toBe(1);
  expect(own?.damage).toBeGreaterThanOrEqual(111);
  expect((await db.query<{ hp: number }>("SELECT hp FROM dragon_groups")).rows[0]?.hp).toBe(500000 - (own?.damage ?? 0));
});

it("rejects replayed instruction versions without awarding another hit", async () => {
  await db.query("SELECT dragon_action('shoot',_group=>$1,_direction=>0,_version=>0)", [group]);
  const before = await db.query("SELECT hp FROM dragon_groups");
  await expect(db.query("SELECT dragon_action('shoot',_group=>$1,_direction=>0,_version=>0)", [group])).rejects.toThrow("Səhifəni yeniləyin");
  expect((await db.query("SELECT hp FROM dragon_groups")).rows).toEqual(before.rows);
});

it("a wrong position still costs exactly 200 health", async () => {
  const result = await db.query<{ result: { message: string } }>(
    "SELECT dragon_action('shoot',_group=>$1,_direction=>1,_version=>0) result", [group]);
  expect(result.rows[0]?.result.message).toBe("Səhv mövqe: 200 can itirdiniz.");
  expect((await db.query("SELECT hp,version,damage FROM dragon_members")).rows[0]).toMatchObject({ hp: 1800, version: 1, damage: 0 });
  expect((await db.query<{ hp: number }>("SELECT hp FROM dragon_groups")).rows[0]?.hp).toBe(500000);
});

it("denies anonymous shots", async () => {
  await db.exec("SELECT set_config('test.user','',false)");
  await expect(db.query("SELECT dragon_action('shoot',_group=>$1,_direction=>0,_version=>0)", [group])).rejects.toThrow("Giriş tələb olunur");
});

it("keeps joiners above the creator in stable arrival order regardless of damage", async () => {
  const first = "10000000-0000-4000-8000-000000000002";
  const second = "10000000-0000-4000-8000-000000000003";
  await db.exec(`INSERT INTO profiles VALUES('${first}','First',5,'insan'),('${second}','Second',5,'insan');
    INSERT INTO dragon_members(group_id,user_id,joined_at,damage) VALUES('${group}','${first}','2026-12-10 17:01:00+00',100),('${group}','${second}','2026-12-10 17:02:00+00',500);
    UPDATE dragon_members SET damage=1000 WHERE user_id='${player}';`);
  for (const reader of ["dragon_read", "dragon_shot_snapshot"]) {
    const result = await db.query<{ result: { members: { id: string; damage: number }[] } }>(`SELECT ${reader}($1) result`, [group]);
    expect(result.rows[0]?.result.members.map(m => m.id)).toEqual([first, second, player]);
  }
  await db.exec(`UPDATE dragon_members SET damage=2000 WHERE user_id='${first}'`);
  const shot = await db.query<{ result: { shot: { members: { id: string; damage: number }[] } } }>("SELECT dragon_action('shoot',_group=>$1,_direction=>0,_version=>0) result", [group]);
  expect(shot.rows[0]?.result.shot.members.map(m => m.id)).toEqual([first, second, player]);
  expect(shot.rows[0]?.result.shot.members[0]?.damage).toBe(2000);
});

it("does not expose another room through the light snapshot", async () => {
  await db.exec("SELECT set_config('test.user','10000000-0000-4000-8000-000000000099',false)");
  await expect(db.query("SELECT dragon_shot_snapshot($1)", [group])).rejects.toThrow("Qrup üzvü deyilsiniz");
});

it("keeps one pending Dragon invitation until the recipient refuses it", async () => {
  const target = "10000000-0000-4000-8000-000000000002";
  await db.exec(`INSERT INTO profiles VALUES('${target}','Recipient',5,'vampir');`);
  await db.query("SELECT dragon_action('invite',_group=>$1,_target=>$2)", [group, target]);
  const first = (await db.query("SELECT id,created_at,status FROM dragon_invites")).rows;
  await db.query("SELECT dragon_action('invite',_group=>$1,_target=>$2)", [group, target]);
  expect((await db.query("SELECT id,created_at,status FROM dragon_invites")).rows).toEqual(first);
  await db.exec(`SELECT set_config('test.user','${target}',false)`);
  await db.query("SELECT dragon_action('decline',_group=>$1)", [group]);
  expect((await db.query<{ status: string }>("SELECT status FROM dragon_invites")).rows[0]?.status).toBe("declined");
  await db.exec(`SELECT set_config('test.user','${player}',false)`);
  await db.query("SELECT dragon_action('invite',_group=>$1,_target=>$2)", [group, target]);
  expect((await db.query<{ status: string }>("SELECT status FROM dragon_invites")).rows[0]?.status).toBe("pending");
});

it("excludes equipment from the 70000-damage box and gives a strong consumable", async () => {
  await db.exec(`TRUNCATE game_items,game_consumables,player_consumables;
    INSERT INTO game_items VALUES('30000000-0000-4000-8000-000000000001','Sword',5,100);
    INSERT INTO game_consumables VALUES('30000000-0000-4000-8000-000000000002','Potion','potion',40,'hp'),('30000000-0000-4000-8000-000000000006','Yaşıl Almaz','stone',10,NULL);
    UPDATE dragon_groups SET hp=0,status='won'; UPDATE dragon_members SET damage=70000,active=false;`);
  const definition = (await db.query<{ definition: string }>("SELECT pg_get_functiondef('dragon_action(text,uuid,text,integer,integer,text,uuid,integer)'::regprocedure) definition")).rows[0]?.definition;
  expect(definition).toContain("IF _box=5 THEN");
  expect(definition).toContain("public.dragon_green_stone_wins(random())");
  await db.query("SELECT dragon_action('box',_group=>$1,_box=>5)", [group]);
  expect(["potion", "stone"]).toContain((await db.query<{ kind: string }>("SELECT kind FROM player_consumables")).rows[0]?.kind);
  await expect(db.query("SELECT dragon_action('box',_group=>$1,_box=>5)", [group])).rejects.toThrow("Bu qutunu artıq açmısınız");
});

it("drops no potions below the 70000 box and never the 40% heal potion", async () => {
  await db.exec(`TRUNCATE game_items,game_consumables,player_consumables;
    INSERT INTO game_consumables VALUES('30000000-0000-4000-8000-000000000003','Sehirli','potion',40,'heal'),('30000000-0000-4000-8000-000000000004','Can 30','potion',30,'hp'),('30000000-0000-4000-8000-000000000005','Can 40','potion',40,'hp');
    UPDATE dragon_groups SET hp=0,status='won'; UPDATE dragon_members SET damage=70000,active=false;`);
  for (const box of [3, 4]) await expect(db.query("SELECT dragon_action('box',_group=>$1,_box=>$2)", [group, box])).rejects.toThrow("Qutu mükafatları kataloqda yoxdur");
  await db.exec("DELETE FROM game_consumables WHERE potion_stat='hp' AND boost_pct=40");
  await expect(db.query("SELECT dragon_action('box',_group=>$1,_box=>5)", [group])).rejects.toThrow("Qutu mükafatları kataloqda yoxdur");
});

it("uses the complete roll only for the 50000-damage box", async () => {
  await db.exec(`CREATE OR REPLACE FUNCTION dragon_strong_item_wins(_roll double precision) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT true $$;`);
  await db.exec(`TRUNCATE game_items,game_consumables,player_consumables,player_items;
    INSERT INTO game_items VALUES('30000000-0000-4000-8000-000000000010','Sword',5,100,100,100,100,100,100,100,100,100);
    UPDATE dragon_groups SET hp=0,status='won'; UPDATE dragon_members SET damage=70000,active=false;`);
  await db.query("SELECT dragon_action('box',_group=>$1,_box=>3)", [group]);
  expect((await db.query<{ stats: Record<string, unknown> }>("SELECT stats FROM player_items")).rows[0]?.stats).toEqual({ ordinary: true });
  await db.exec("DELETE FROM player_items");
  await db.query("SELECT dragon_action('box',_group=>$1,_box=>4)", [group]);
  const stats = (await db.query<{ stats: Record<string, unknown> }>("SELECT stats FROM player_items")).rows[0]?.stats;
  expect(stats?.["ordinary"]).toBeUndefined();
  expect(stats?.["pct"]).toBeDefined();
});

it("uses exactly thirty percent for special 50000 equipment, with no guaranteed drop", async () => {
  const result = await db.query<{ wins: number; below: boolean; boundary: boolean }>(`SELECT
    (SELECT count(*)::int FROM generate_series(0,9999) n WHERE dragon_strong_item_wins(n/10000.0)) wins,
    dragon_strong_item_wins(0.299999) below, dragon_strong_item_wins(0.30) boundary`);
  expect(result.rows[0]).toEqual({ wins: 3000, below: true, boundary: false });
  await db.exec(`CREATE OR REPLACE FUNCTION dragon_strong_item_wins(_roll double precision) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT false $$;
    TRUNCATE game_items,player_items;
    INSERT INTO game_items VALUES('30000000-0000-4000-8000-000000000010','Sword',5,100,100,100,100,100,100,100,100,100);
    UPDATE dragon_groups SET hp=0,status='won'; UPDATE dragon_members SET damage=50000,active=false;`);
  await db.query("SELECT dragon_action('box',_group=>$1,_box=>4)", [group]);
  expect((await db.query<{ stats: Record<string, unknown> }>("SELECT stats FROM player_items")).rows[0]?.stats).toEqual({ ordinary: true });
  expect((await db.query<{ strong_item: boolean }>("SELECT strong_item FROM dragon_rewards")).rows[0]?.strong_item).toBe(false);
});

it("awards at most one special 50000 item across six groups even when every random roll wins", async () => {
  await db.exec(`CREATE OR REPLACE FUNCTION dragon_strong_item_wins(_roll double precision) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT true $$;
    TRUNCATE game_items,player_items;
    INSERT INTO game_items VALUES('30000000-0000-4000-8000-000000000010','Sword',5,100,100,100,100,100,100,100,100,100);
    UPDATE dragon_groups SET hp=0,status='won'; UPDATE dragon_members SET damage=50000,active=false;`);
  await db.query("SELECT dragon_action('box',_group=>$1,_box=>4)", [group]);
  for (let i=2; i<=6; i++) {
    const nextGroup = `20000000-0000-4000-8000-00000000000${i}`;
    await db.query("INSERT INTO dragon_groups(id,name,leader_id,hp,status) VALUES($1,'Next',$2,0,'won')", [nextGroup,player]);
    await db.query("INSERT INTO dragon_members(group_id,user_id,damage,active) VALUES($1,$2,50000,false)", [nextGroup,player]);
    await db.query("SELECT dragon_action('box',_group=>$1,_box=>4)", [nextGroup]);
  }
  const rewards = (await db.query<{ strong_item:boolean }>("SELECT strong_item FROM dragon_rewards WHERE box=4")).rows;
  expect(rewards).toHaveLength(6);
  expect(rewards.filter(r=>r.strong_item)).toHaveLength(1);
  const items = (await db.query<{ stats: Record<string, unknown> }>("SELECT stats FROM player_items")).rows;
  expect(items).toHaveLength(6);
  expect(items.filter(i=>i.stats['ordinary']===true)).toHaveLength(5);
  await expect(db.query("SELECT dragon_action('box',_group=>$1,_box=>4)",[group])).rejects.toThrow("Bu qutunu artıq açmısınız");
});

it("scopes special equipment to its account and Baku day, independent of selling and ordinary drops", async () => {
  await db.query("INSERT INTO dragon_rewards(group_id,user_id,box,reward_name,strong_item,created_at) VALUES($1,$2,4,'Sword',true,'2026-12-14 20:00:00+00')", [group,player]);
  const result = await db.query<{ before:boolean; same:boolean; next:boolean; other:boolean }>(`SELECT
    dragon_strong_item_claimed($1,'2026-12-14 19:59:59+00') before,
    dragon_strong_item_claimed($1,'2026-12-15 19:59:59+00') same,
    dragon_strong_item_claimed($1,'2026-12-15 20:00:00+00') next,
    dragon_strong_item_claimed('10000000-0000-4000-8000-000000000002','2026-12-15 10:00:00+00') other`,[player]);
  expect(result.rows[0]).toEqual({before:false,same:true,next:false,other:false});
  await db.exec("UPDATE dragon_rewards SET strong_item=false");
  expect((await db.query<{ claimed:boolean }>("SELECT dragon_strong_item_claimed($1,'2026-12-15 10:00:00+00') claimed",[player])).rows[0]?.claimed).toBe(false);
  await db.exec("UPDATE dragon_rewards SET strong_item=true,box=3");
  expect((await db.query<{ claimed:boolean }>("SELECT dragon_strong_item_claimed($1,'2026-12-15 10:00:00+00') claimed",[player])).rows[0]?.claimed).toBe(false);
  const definition = (await db.query<{ definition:string }>("SELECT pg_get_functiondef('dragon_action(text,uuid,text,integer,integer,text,uuid,integer)'::regprocedure) definition")).rows[0]?.definition;
  expect(definition).toContain("PERFORM 1 FROM public.profiles WHERE id=uid FOR UPDATE;");
  expect(definition).toContain("public.dragon_strong_item_claimed(uid,clock_timestamp())");
});

it("keeps every 50000-box parameter within the agreed ranges and chances", async () => {
  await db.exec(`TRUNCATE game_items;
    INSERT INTO game_items VALUES('30000000-0000-4000-8000-000000000010','Sword',5,100,100,100,100,100,100,100,100,100);`);
  const result = await db.query<{ stats: {
    damage_min: number; damage_max: number; hp: number; defense: number;
    crit: number; anti_crit: number; dodge: number; anti_dodge: number;
    bonus_health: number; pct: Record<string, number>;
  } }>("SELECT dragon_roll_50000_item_stats(to_jsonb(game_items)) stats FROM game_items CROSS JOIN generate_series(1,2000)");
  let oneBonus = 0;
  let twoBonuses = 0;
  let bonusHealth = 0;
  for (const { stats } of result.rows) {
    for (const key of ["damage_min", "damage_max", "hp", "defense"] as const) {
      expect(stats[key]).toBeGreaterThanOrEqual(105);
      expect(stats[key]).toBeLessThanOrEqual(112);
    }
    for (const key of ["crit", "anti_crit", "dodge", "anti_dodge"] as const) {
      expect(stats[key]).toBe(stats.crit);
      expect(stats[key]).toBeGreaterThanOrEqual(160);
      expect(stats[key]).toBeLessThanOrEqual(190);
    }
    const percentages = Object.values(stats.pct);
    expect([1, 2]).toContain(percentages.length);
    if (percentages.length === 1) {
      oneBonus += 1;
      expect(percentages[0]).toBeGreaterThanOrEqual(14);
      expect(percentages[0]).toBeLessThanOrEqual(20);
    } else {
      twoBonuses += 1;
      for (const pct of percentages) {
        expect(pct).toBeGreaterThanOrEqual(16);
        expect(pct).toBeLessThanOrEqual(24);
      }
    }
    expect(stats.bonus_health === 0 || (stats.bonus_health >= 200 && stats.bonus_health <= 500)).toBe(true);
    if (stats.bonus_health > 0) bonusHealth += 1;
  }
  expect(oneBonus).toBeGreaterThan(1200);
  expect(twoBonuses).toBeGreaterThan(400);
  expect(oneBonus + twoBonuses).toBe(2000);
  expect(bonusHealth).toBeGreaterThan(250);
  expect(bonusHealth).toBeLessThan(550);
});

it("returns the written instruction in both reads and shot responses without exposing the numeric column", async () => {
  await db.query("SELECT set_config('test.user',$1,false)", [player]);
  for (const reader of ["dragon_read", "dragon_shot_snapshot"]) {
    const read = await db.query<{ own: Record<string, unknown> }>(`SELECT ${reader}($1)->'own' own`, [group]);
    const own = read.rows[0]?.own;
    expect(own).not.toHaveProperty("direction");
    expect(own?.["hint"]).toContain("<svg");
    expect(own?.["instruction"]).toBe("Yaxınlaşıb ox-u atın");
  }
  const shot = await db.query<{ result: { shot: { own: Record<string, unknown> } } }>("SELECT dragon_action('shoot',_group=>$1,_direction=>0,_version=>0) result", [group]);
  expect(shot.rows[0]?.result.shot.own).not.toHaveProperty("direction");
  expect(shot.rows[0]?.result.shot.own["instruction"]).toMatch(/^(Yaxınlaşıb|Geri çəkilib|Sağa çəkilib|Sola çəkilib) ox-u atın$/);
  const grant = await db.query<{ ok: boolean }>("SELECT has_column_privilege('authenticated','dragon_members','direction','SELECT') ok");
  expect(grant.rows[0]?.ok).toBe(false);
});

 it("uses exactly three percent for the Dragon green stone including the boundary", async () => {
  const result = await db.query<{ wins: number; below: boolean; boundary: boolean }>(`SELECT
    (SELECT count(*)::int FROM generate_series(0,9999) n WHERE dragon_green_stone_wins(n/10000.0)) wins,
    dragon_green_stone_wins(0.029999) below, dragon_green_stone_wins(0.03) boundary`);
  expect(result.rows[0]).toEqual({ wins: 300, below: true, boundary: false });
});

it.each(["Qara Almaz", "Yaşıl Almaz"])("after %s gives only timed potions in five more groups", async (stone) => {
  await db.exec(`TRUNCATE game_consumables,player_consumables;
    INSERT INTO game_consumables VALUES
    ('30000000-0000-4000-8000-000000000020','Can 40','potion',40,'hp'),
    ('30000000-0000-4000-8000-000000000021','Qara Almaz','stone',10,NULL),
    ('30000000-0000-4000-8000-000000000022','Yaşıl Almaz','stone',10,NULL),
    ('30000000-0000-4000-8000-000000000023','Sehirli','potion',40,'heal');`);
  await db.query("INSERT INTO dragon_rewards(group_id,user_id,box,reward_name) VALUES($1,$2,5,$3)", [group,player,stone]);
  for (let i=2;i<=6;i++) {
    const nextGroup = `20000000-0000-4000-8000-00000000000${i}`;
    await db.query("INSERT INTO dragon_groups(id,name,leader_id,hp,status) VALUES($1,'Next',$2,0,'won')", [nextGroup,player]);
    await db.query("INSERT INTO dragon_members(group_id,user_id,damage,active) VALUES($1,$2,70000,false)", [nextGroup,player]);
    await db.query("SELECT dragon_action('box',_group=>$1,_box=>5)", [nextGroup]);
  }
  const rewards = await db.query<{ reward_name: string }>("SELECT reward_name FROM dragon_rewards WHERE group_id<>$1", [group]);
  expect(rewards.rows).toHaveLength(5);
  expect(rewards.rows.every(r=>r.reward_name==='Can 40')).toBe(true);
  expect((await db.query<{ kind:string }>("SELECT kind FROM player_consumables")).rows).toEqual(Array.from({length:5},()=>({kind:'potion'})));
});

it("scopes the limit to the account, fifth box and Baku day, not the bag", async () => {
  await db.query("INSERT INTO dragon_rewards(group_id,user_id,box,reward_name,created_at) VALUES($1,$2,5,'Yaşıl Almaz','2026-12-14 20:00:00+00')", [group,player]);
  const result = await db.query<{ before:boolean; same:boolean; next:boolean; other:boolean }>(`SELECT
    dragon_stone_claimed($1,'2026-12-14 19:59:59+00') before,
    dragon_stone_claimed($1,'2026-12-15 19:59:59+00') same,
    dragon_stone_claimed($1,'2026-12-15 20:00:00+00') next,
    dragon_stone_claimed('10000000-0000-4000-8000-000000000002','2026-12-15 10:00:00+00') other`,[player]);
  expect(result.rows[0]).toEqual({before:false,same:true,next:false,other:false});
  await db.exec("UPDATE dragon_rewards SET box=4");
  expect((await db.query<{ claimed:boolean }>("SELECT dragon_stone_claimed($1,'2026-12-15 10:00:00+00') claimed",[player])).rows[0]?.claimed).toBe(false);
  await db.exec("UPDATE dragon_rewards SET box=5,reward_name='Can Məcunu 40%'");
  expect((await db.query<{ claimed:boolean }>("SELECT dragon_stone_claimed($1,'2026-12-15 10:00:00+00') claimed",[player])).rows[0]?.claimed).toBe(false);
});

it("keeps a previously radar-flagged player eligible for a stone and special item", async () => {
  await db.exec(`CREATE OR REPLACE FUNCTION dragon_strong_item_wins(_roll double precision) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT true $$;
    CREATE OR REPLACE FUNCTION dragon_green_stone_wins(_roll double precision) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT true $$;
    TRUNCATE game_items,player_items,game_consumables,player_consumables;
    INSERT INTO game_items VALUES('30000000-0000-4000-8000-000000000010','Sword',5,100,100,100,100,100,100,100,100,100);
    INSERT INTO game_consumables VALUES
    ('30000000-0000-4000-8000-000000000020','Can 40','potion',40,'hp'),
    ('30000000-0000-4000-8000-000000000021','Qara Almaz','stone',10,NULL),
    ('30000000-0000-4000-8000-000000000022','Yaşıl Almaz','stone',10,NULL);
    UPDATE dragon_groups SET hp=0,status='won'; UPDATE dragon_members SET damage=70000,active=false;`);
  await db.query("INSERT INTO bot_suspicions(user_id,note) VALUES($1,'Draqon: 25 ardıcıl hərəkət eyni ritmlə (orta 1000 ms, kənarlaşma 20 ms)')", [player]);
  await db.query("SELECT dragon_action('box',_group=>$1,_box=>5)", [group]);
  await db.query("SELECT dragon_action('box',_group=>$1,_box=>4)", [group]);
  const rewards = (await db.query<{ box:number; reward_name:string; strong_item:boolean }>("SELECT box,reward_name,strong_item FROM dragon_rewards ORDER BY box")).rows;
  expect(rewards).toEqual([{ box:4, reward_name:'Sword', strong_item:true }, { box:5, reward_name:'Yaşıl Almaz', strong_item:false }]);
  expect((await db.query<{ stats: Record<string, unknown> }>("SELECT stats FROM player_items")).rows[0]?.stats["ordinary"]).toBeUndefined();
  const notes = (await db.query<{ note:string }>("SELECT note FROM bot_suspicions WHERE note LIKE 'Draqon cəzası%' ORDER BY note")).rows.map(r=>r.note);
  expect(notes).toEqual([]);
});

it("never applies the retired radar to historical flags and preserves private helper permissions", async () => {
  await db.query(`INSERT INTO bot_suspicions(user_id,note,created_at) VALUES
    ($1,'Mob döyüşü: 25 ardıcıl hərəkət eyni ritmlə','2026-12-14 17:30:00+00'),
    ($1,'Skript kliki: proqramla basılıb','2026-12-14 16:30:00+00'),
    ($1,'Draqon cəzası: radara düşdüyü üçün 70 minlik qutudan yalnız «Can 40» verildi','2026-12-14 17:40:00+00')`, [player]);
  const q = (at: string) => db.query<{ f:boolean }>("SELECT dragon_radar_flagged($1,$2::timestamptz) f", [player, at]).then(r => r.rows[0]?.f);
  expect(await q('2026-12-14 18:00:00+00')).toBe(false);
  await db.query("INSERT INTO bot_suspicions(user_id,note,created_at) VALUES($1,'Skript kliki: proqramla basılıb','2026-12-14 17:05:00+00')", [player]);
  expect(await q('2026-12-14 18:00:00+00')).toBe(false);
  expect(await q('2026-12-14 20:00:00+00')).toBe(false);
  await db.exec(`TRUNCATE bot_suspicions,game_consumables,player_consumables;
    CREATE OR REPLACE FUNCTION dragon_green_stone_wins(_roll double precision) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT true $$;
    INSERT INTO game_consumables VALUES('30000000-0000-4000-8000-000000000022','Yaşıl Almaz','stone',10,NULL);
    UPDATE dragon_groups SET hp=0,status='won'; UPDATE dragon_members SET damage=70000,active=false;`);
  await db.query("SELECT dragon_action('box',_group=>$1,_box=>5)", [group]);
  expect((await db.query<{ reward_name:string }>("SELECT reward_name FROM dragon_rewards")).rows[0]?.reward_name).toBe('Yaşıl Almaz');
  expect((await db.query("SELECT 1 FROM bot_suspicions")).rows).toHaveLength(0);
  expect((await db.query<{ ok:boolean }>("SELECT has_function_privilege('authenticated','dragon_radar_flagged(uuid,timestamptz)','EXECUTE') ok")).rows[0]?.ok).toBe(false);
});
