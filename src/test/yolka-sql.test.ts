import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { yolkaExpBonus, yolkaPrize } from "@/lib/yolka-rules";

const db = new PGlite();
const uid = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const mob = (n: number) => `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const as = (n: number) => db.exec(`SELECT set_config('test.uid','${uid(n)}',false)`);
const ends = (when: string) => db.exec(`CREATE OR REPLACE FUNCTION public.yolka_ends_at() RETURNS timestamptz LANGUAGE sql STABLE AS $$ SELECT ${when} $$`);

describe("Yeni İl Yolkası protected rules", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY,login text,level integer DEFAULT 1,side text DEFAULT 'insan',exp integer DEFAULT 0,gold integer DEFAULT 0,vip_until timestamptz);
      CREATE TABLE game_mobs(id uuid PRIMARY KEY,level integer);
      CREATE TABLE mob_battles(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,mob_id uuid,status text DEFAULT 'active');
      CREATE TABLE game_consumables(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),kind text,name text,created_at timestamptz DEFAULT now());
      CREATE TABLE player_consumables(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,consumable_id uuid,kind text,price_paid integer);
      CREATE TABLE system_messages(user_id uuid,body text);
      CREATE FUNCTION assert_game_access() RETURNS void LANGUAGE sql AS $$ SELECT $$;
      CREATE FUNCTION game_account_blocked(_u uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT _u = '${uid(99)}'::uuid $$;
      CREATE FUNCTION apply_level_up(_u uuid) RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;
      INSERT INTO game_mobs VALUES('${mob(5)}',5),('${mob(4)}',4);
      INSERT INTO game_consumables(kind,name) VALUES('stone','Yaşıl Almaz'),('stone','Qara Almaz');`);
    await db.exec(readFileSync("drizzle/migrations/0183_yolka_new_year_event.sql", "utf8").replace(/SELECT cron\.schedule[\s\S]*$/, ""));
    await ends("now() + interval '1 day'");
  }, 30000);
  afterAll(async () => { await db.close(); });

  it("matches the ten percent level experience shown to players", async () => {
    for (let level = 1; level <= 15; level += 1) {
      const r = await db.query<{ bonus: number }>("SELECT yolka_exp_bonus($1) bonus", [level]);
      expect(r.rows[0]?.bonus).toBe(yolkaExpBonus(level));
    }
    expect(yolkaExpBonus(10)).toBe(26214);
  });

  it("drops ornaments only on wins against own-level or higher mobs, about one in five", async () => {
    await db.exec(`INSERT INTO profiles(id,login,level) VALUES('${uid(1)}','A',5);
      INSERT INTO mob_battles(user_id,mob_id) SELECT '${uid(1)}','${mob(5)}' FROM generate_series(1,1000);
      INSERT INTO mob_battles(user_id,mob_id) SELECT '${uid(1)}','${mob(4)}' FROM generate_series(1,200);
      UPDATE mob_battles SET status='lost' WHERE mob_id='${mob(5)}' AND id IN (SELECT id FROM mob_battles WHERE mob_id='${mob(5)}' LIMIT 200);
      UPDATE mob_battles SET status='won' WHERE status='active';
      UPDATE mob_battles SET status='won' WHERE status='won';`);
    const r = await db.query<{ n: number; low: number; lost: number; kinds: number; held: number }>(`SELECT count(drop_ornament)::int n,
      count(drop_ornament) FILTER (WHERE mob_id='${mob(4)}')::int low, count(drop_ornament) FILTER (WHERE status='lost')::int lost,
      count(DISTINCT drop_ornament)::int kinds, (SELECT o1+o2+o3+o4+o5 FROM yolka_players WHERE user_id='${uid(1)}')::int held FROM mob_battles`);
    const row = r.rows[0]!;
    expect(row.low).toBe(0);
    expect(row.lost).toBe(0);
    expect(row.n).toBeGreaterThan(110);
    expect(row.n).toBeLessThan(215);
    expect(row.kinds).toBe(5);
    expect(row.held).toBe(row.n);
  });

  it("hands every held ornament over exactly once", async () => {
    await as(1);
    const before = (await db.query<{ held: number }>(`SELECT (o1+o2+o3+o4+o5)::int held FROM yolka_players WHERE user_id='${uid(1)}'`)).rows[0]!.held;
    const state = (await db.query<{ s: { points: number; counts: number[]; place: number } }>("SELECT yolka_give() s")).rows[0]!.s;
    expect(state.points).toBe(before);
    expect(state.counts).toEqual([0, 0, 0, 0, 0]);
    expect(state.place).toBe(1);
    await expect(db.query("SELECT yolka_give()")).rejects.toThrow("Təhvil veriləcək bəzək yoxdur");
  });

  it("pays each place once at the end and nothing before it", async () => {
    await db.exec(`DELETE FROM yolka_players; DELETE FROM profiles;
      INSERT INTO profiles(id,login,level,gold,exp) SELECT ('10000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'P'||n,10,0,0 FROM generate_series(1,12) n;
      INSERT INTO profiles(id,login,level) VALUES('${uid(99)}','Banned',10);
      INSERT INTO yolka_players(user_id,points) SELECT ('10000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,100-n FROM generate_series(1,12) n;
      INSERT INTO yolka_players(user_id,points) VALUES('${uid(99)}',999);`);
    await db.exec("SELECT yolka_settle()");
    expect((await db.query("SELECT 1 FROM yolka_rewards")).rows).toHaveLength(0);
    await ends("now() - interval '1 minute'");
    await as(1);
    await expect(db.query("SELECT yolka_give()")).rejects.toThrow("Yolka yarışı bitib");
    await db.exec("SELECT yolka_settle(); SELECT yolka_settle();");
    const rows = (await db.query<{ n: number; gold: number; exp: number; vip: boolean; stones: string | null; count: number }>(`SELECT substr(p.login,2)::int n,p.gold,p.exp,
      coalesce(p.vip_until > now() + interval '6 days 23 hours' AND p.vip_until < now() + interval '7 days 1 hour',false) vip,
      (SELECT min(c.name) FROM player_consumables o JOIN game_consumables c ON c.id=o.consumable_id WHERE o.user_id=p.id) stones,
      (SELECT count(*)::int FROM player_consumables o WHERE o.user_id=p.id) count
      FROM profiles p WHERE p.login <> 'Banned' ORDER BY 1`)).rows;
    for (const r of rows) {
      const prize = yolkaPrize(r.n);
      expect(r.gold).toBe(prize?.gold ?? 0);
      expect(r.exp).toBe(prize ? 26214 : 0);
      expect(r.vip).toBe((prize?.vipDays ?? 0) === 7);
      expect(r.stones).toBe(prize?.stone ?? null);
      expect(r.count).toBe(prize?.stones ?? 0);
    }
    expect(rows[0]).toMatchObject({ gold: 10_000_000, vip: true });
    expect(rows[1]).toMatchObject({ gold: 2_000_000, stones: "Yaşıl Almaz", count: 3 });
    expect(rows[2]).toMatchObject({ gold: 2_000_000, stones: "Qara Almaz", count: 3 });
    expect((await db.query("SELECT 1 FROM yolka_rewards")).rows).toHaveLength(10);
    expect((await db.query(`SELECT 1 FROM profiles WHERE login='Banned' AND (gold>0 OR exp>0)`)).rows).toHaveLength(0);
  });
});
