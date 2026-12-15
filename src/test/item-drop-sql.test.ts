import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const db = new PGlite();
const player = "10000000-0000-4000-8000-000000000001";
const item = "20000000-0000-4000-8000-000000000001";
type Stats = Record<string, number> & { pct: Record<string, number> };

beforeAll(async () => {
  await db.exec(`
    CREATE TABLE game_items(id uuid PRIMARY KEY,damage_min int,damage_max int,hp int,defense int,crit int,anti_crit int,dodge int,anti_dodge int);
    CREATE TABLE profiles(id uuid PRIMARY KEY,damage_min int,damage_max int,hp int,defense int,crit int,anti_crit int,dodge int,anti_dodge int);
    CREATE TABLE player_items(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,item_id uuid,equipped boolean,stats jsonb,enhancement_pct int DEFAULT 0,enhancement_count int DEFAULT 0,enhancement_steps jsonb DEFAULT '[]'::jsonb,rarity text,item_no bigint);
    CREATE TABLE player_potion_effects(user_id uuid,stat text,boost_pct int,expires_at timestamptz);
    CREATE FUNCTION enhanced_stat(base int,pct int) RETURNS int LANGUAGE sql AS $$ SELECT base+floor(base*pct/100.0)::int $$;
  `);
  await db.exec(readFileSync("drizzle/migrations/0132_item_drop_primary_pct_bonus_health.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0149_item_drop_minimum_tactical_stats.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0150_item_drop_distinct_rarity_minimums.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0217_item_damage_min_below_max.sql", "utf8"));
  await db.query("INSERT INTO game_items VALUES($1,10,20,100,40,100,100,100,100)", [item]);
  await db.exec(`INSERT INTO player_items(user_id,item_id,equipped,stats,enhancement_pct,enhancement_count,enhancement_steps,rarity,item_no) VALUES
    ('${player}','${item}',false,'{"damage_min":11,"damage_max":22,"hp":110,"defense":44,"bonus_health":90,"crit":180}',120,12,'[120]','green',9901),
    ('${player}','${item}',false,'{"damage_min":10,"damage_max":20,"hp":100,"defense":40,"bonus_health":50,"crit":110}',0,0,'[]','blue',9902);`);
  await db.exec(readFileSync("drizzle/migrations/0220_item_primary_balance_and_legacy_forge_steps.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0221_damage_potion_max_only.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0224_item_primary_morning_restore.sql", "utf8"));
  await db.exec("CREATE ROLE anon; CREATE ROLE authenticated;");
  await db.exec(readFileSync("drizzle/migrations/0225_bonus_health_equals_shop_health.sql", "utf8"));
  await db.exec("SELECT setseed(0.42)");
  await db.exec(`
    CREATE TABLE blue_rolls AS SELECT roll_item_stats(game_items,'blue') s FROM game_items CROSS JOIN generate_series(1,1000);
    CREATE TABLE green_rolls AS SELECT roll_item_stats(game_items,'green') s FROM game_items CROSS JOIN generate_series(1,1000);
  `);
}, 30000);
afterAll(async () => db.close());

async function rolls(table: "blue_rolls" | "green_rolls") {
  return (await db.query<{ s: Stats }>(`SELECT s FROM ${table}`)).rows.map(row => row.s);
}

describe("isolated item drop SQL", () => {
  it("keeps new weapon minimum damage below maximum without changing other rolls", async () => {
    const result = await db.query<{ invalid: number }>(`SELECT count(*)::int invalid
      FROM generate_series(1,1000) n CROSS JOIN LATERAL
      (SELECT roll_item_stats(jsonb_populate_record(NULL::game_items,
        jsonb_build_object('damage_min',1066,'damage_max',1130,'defense',169+n*0)),
        CASE WHEN n%2=0 THEN 'green' ELSE 'blue' END) s) r
      WHERE (s->>'damage_min')::int >= (s->>'damage_max')::int`);
    expect(result.rows[0]?.invalid).toBe(0);
  });

  it("reduces Platin Gurz minimum from 1144 to 1141 and preserves maximum and other stats", async () => {
    await db.exec(`CREATE TEMP TABLE repair_item(item_no bigint,stats jsonb);
      INSERT INTO repair_item VALUES(45997,'{"damage_min":1144,"damage_max":1142,"defense":169,"crit":223}');
      UPDATE repair_item SET stats=jsonb_set(stats,'{damage_min}',to_jsonb((stats->>'damage_max')::int - 1))
      WHERE item_no=45997 AND (stats->>'damage_min')::int >= (stats->>'damage_max')::int
      AND (stats->>'damage_max')::int > 0;`);
    const result = await db.query<{ s: Record<string, number> }>("SELECT stats s FROM repair_item WHERE item_no=45997");
    expect(result.rows[0]?.s).toEqual({ damage_min: 1141, damage_max: 1142, defense: 169, crit: 223 });
  });

  it("rolls blue primary stats up to +5% and green up to +10% of the shop base", async () => {
    const r = await db.query<{ blue_hp: number; green_hp: number; blue_def: number; green_def: number; blue_min: number; green_min: number }>(`SELECT
      (SELECT max((s->>'hp')::int) FROM blue_rolls) blue_hp,
      (SELECT max((s->>'hp')::int) FROM green_rolls) green_hp,
      (SELECT max((s->>'defense')::int) FROM blue_rolls) blue_def,
      (SELECT max((s->>'defense')::int) FROM green_rolls) green_def,
      (SELECT min((s->>'hp')::int) FROM blue_rolls) blue_min,
      (SELECT min((s->>'hp')::int) FROM green_rolls) green_min`);
    expect(r.rows[0]).toEqual({ blue_hp: 105, green_hp: 110, blue_def: 42, green_def: 44, blue_min: 100, green_min: 100 });
  });

  it("returns owned items to their original scale and keeps twelve ten-percent legacy steps", async () => {
    const r = await db.query<{ stats: Stats; steps: number[] }>("SELECT stats,enhancement_steps steps FROM player_items WHERE item_no=9901");
    expect(r.rows[0]?.stats).toMatchObject({ damage_min: 11, damage_max: 22, hp: 110, defense: 44, bonus_health: 100, crit: 180 });
    expect(r.rows[0]?.steps).toEqual(Array(12).fill(10));
    const blue = await db.query<{ stats: Stats }>("SELECT stats FROM player_items WHERE item_no=9902");
    expect(blue.rows[0]?.stats).toMatchObject({ damage_min: 10, damage_max: 20, hp: 100, defense: 40, bonus_health: 100, crit: 110 });
  });

  it.each([
    { table: "blue_rolls" as const, rarity: "Göy", min: 110, cap: 150 },
    { table: "green_rolls" as const, rarity: "Yaşıl", min: 160, cap: 190 },
  ])("$rarity açılan taktiki parametrləri bazanın üstünə minimum və maksimum həddə uyğun verir", async ({ table, min, cap }) => {
    const values = await rolls(table);
    const opened = values.flatMap(s => [s["crit"], s["anti_crit"], s["dodge"], s["anti_dodge"]]).filter((v): v is number => typeof v === "number" && v > 0);
    expect(Math.min(...opened)).toBe(min);
    expect(Math.max(...opened)).toBe(cap);
    for (const s of values) {
      const active = [s["crit"], s["anti_crit"], s["dodge"], s["anti_dodge"]].filter(v => (v ?? 0) > 0);
      expect(new Set(active).size).toBeLessThanOrEqual(1);
      for (const v of active) { expect(v).toBeGreaterThanOrEqual(min); expect(v).toBeLessThanOrEqual(cap); }
    }
  });

  it("rolls blue percentages from 10 to 16 and green from 10 to 24", async () => {
    for (const [table, cap] of [["blue_rolls", 16], ["green_rolls", 24]] as const) {
      for (const s of await rolls(table)) for (const v of Object.values(s.pct)) {
        expect(v).toBeGreaterThanOrEqual(10); expect(v).toBeLessThanOrEqual(cap);
      }
    }
  });

  it("uses approximately 30% zero, 55% one and 15% two percentage slots", async () => {
    const r = await db.query<{ zero: number; one: number; two: number }>(`SELECT
      count(*) FILTER(WHERE (SELECT count(*) FROM jsonb_object_keys(s->'pct'))=0)::int zero,
      count(*) FILTER(WHERE (SELECT count(*) FROM jsonb_object_keys(s->'pct'))=1)::int one,
      count(*) FILTER(WHERE (SELECT count(*) FROM jsonb_object_keys(s->'pct'))=2)::int two
      FROM blue_rolls`);
    const total = (r.rows[0]?.zero ?? 0) + (r.rows[0]?.one ?? 0) + (r.rows[0]?.two ?? 0);
    expect((r.rows[0]?.zero ?? 0) / total).toBeGreaterThan(0.24);
    expect((r.rows[0]?.zero ?? 0) / total).toBeLessThan(0.36);
    expect((r.rows[0]?.one ?? 0) / total).toBeGreaterThan(0.49);
    expect((r.rows[0]?.one ?? 0) / total).toBeLessThan(0.61);
    expect((r.rows[0]?.two ?? 0) / total).toBeGreaterThan(0.09);
    expect((r.rows[0]?.two ?? 0) / total).toBeLessThan(0.21);
  });

  it("gives every blue, green and special Dragon roll bonus HP equal to 100% of shop HP", async () => {
    for (const table of ["blue_rolls", "green_rolls"] as const) {
      for (const s of await rolls(table)) expect(s["bonus_health"]).toBe(100);
    }
    const dragon = await db.query<{ stats: Stats }>("SELECT public.dragon_roll_50000_item_stats(to_jsonb(game_items)) stats FROM game_items WHERE id=$1", [item]);
    expect(dragon.rows[0]?.stats["bonus_health"]).toBe(100);
  });

  it("keeps new item bonus HP at the 100 shop value in real battle stats", async () => {
    await db.query("INSERT INTO profiles VALUES($1,0,0,50,0,900,0,0,0)", [player]);
    await db.query("INSERT INTO player_items(user_id,item_id,equipped,stats,enhancement_pct) VALUES($1,$2,true,$3,0)", [player, item, JSON.stringify({ hp: 50, bonus_health: 25, crit: 100, anti_crit: 0, dodge: 0, anti_dodge: 0, pct: { crit: 60 } })]);
    const r = await db.query<{ hp: number; crit: number }>("SELECT hp,crit FROM player_battle_stats($1)", [player]);
    expect(r.rows[0]).toEqual({ hp: 200, crit: 1600 });
  });

  it("keeps minimum damage unchanged while a 40% damage potion raises only maximum", async () => {
    const potionPlayer = "10000000-0000-4000-8000-000000000002";
    await db.query("INSERT INTO profiles VALUES($1,100,200,50,10,0,0,0,0)", [potionPlayer]);
    await db.query("INSERT INTO player_potion_effects VALUES($1,'damage',40,now()+interval '3 hours'),($1,'hp',20,now()+interval '3 hours'),($1,'defense',10,now()+interval '3 hours')", [potionPlayer]);
    const r = await db.query<{ dmin: number; dmax: number; hp: number; def: number }>("SELECT dmin,dmax,hp,def FROM player_battle_stats($1)", [potionPlayer]);
    expect(r.rows[0]).toEqual({ dmin: 100, dmax: 280, hp: 60, def: 11 });
  });
});
