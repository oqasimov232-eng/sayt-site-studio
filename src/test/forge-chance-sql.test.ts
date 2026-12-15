import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { forgeSuccessChance } from "@/lib/consumable-rules";

const db = new PGlite();
describe("protected tiered forge chance", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '10000000-0000-4000-8000-000000000001'::uuid $$;
      CREATE FUNCTION public.assert_game_access() RETURNS void LANGUAGE plpgsql AS $$ BEGIN END $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY,gold integer);
      CREATE TABLE player_items(id uuid PRIMARY KEY,user_id uuid,item_id uuid,equipped boolean,enhancement_pct integer,enhancement_count integer);
      CREATE TABLE game_items(id uuid PRIMARY KEY,price_gold integer,damage_min integer,damage_max integer,hp integer,defense integer);
      CREATE TABLE game_consumables(id uuid PRIMARY KEY,kind text,name text,boost_pct integer,success_pct integer);
      CREATE TABLE player_consumables(id uuid PRIMARY KEY,user_id uuid,kind text,consumable_id uuid);
      CREATE TABLE mob_battles(user_id uuid,status text);`);
    const original = readFileSync("drizzle/migrations/0024_cumulative_bonuses_consumables_forge.sql", "utf8");
    const forge = original.match(/CREATE FUNCTION public\.forge_item[\s\S]*?END \$\$;/)?.[0];
    if (!forge) throw new Error("Missing forge fixture");
    await db.exec(forge);
    await db.exec(readFileSync("drizzle/migrations/0182_forge_tiered_stone_chance.sql", "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0188_forge_second_guaranteed.sql", "utf8"));
    await db.exec("CREATE OR REPLACE FUNCTION public.enhanced_stat(_base integer,_pct integer) RETURNS integer LANGUAGE sql IMMUTABLE AS $$ SELECT CASE WHEN _base=0 THEN 0 ELSE round(_base::numeric*(100+_pct)/100)::integer END $$;");
    await db.exec(readFileSync("drizzle/migrations/0219_forge_compound_live_stats.sql", "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0222_forge_live_growth_capped_at_120.sql", "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0223_forge_live_growth_without_ceiling.sql", "utf8"));
  }, 30000);
  afterAll(async () => { await db.close(); });
  it.each(["Ag Almaz", "Qara Almaz", "Sari Almaz"])("matches 100/100/standard for %s", async name => {
    for (const [step, expected] of [[0, 100], [1, 100], [2, 50], [9, 50]] as const) {
      const result = await db.query<{ chance: number }>("SELECT forge_success_chance($1,50,$2) chance", [name, step]);
      expect(result.rows[0]?.chance).toBe(expected);
      expect(forgeSuccessChance(name, 50, step)).toBe(expected);
    }
  });
  it.each(["Yaşıl Almaz", "Göy Almaz"])("keeps %s guaranteed", async name => {
    const result = await db.query<{ chance: number }>("SELECT forge_success_chance($1,100,n) chance FROM generate_series(0,12) n", [name]);
    expect(result.rows.map(row => row.chance)).toEqual(Array(13).fill(100));
  });
  it("guarantees a fresh item enhancement while spending exactly one stone and the item gold fee", async () => {
    await db.exec(`INSERT INTO profiles VALUES(auth.uid(),1000);
      INSERT INTO game_items VALUES('20000000-0000-4000-8000-000000000001',100,10,20,0,0);
      INSERT INTO player_items VALUES('30000000-0000-4000-8000-000000000001',auth.uid(),'20000000-0000-4000-8000-000000000001',false,0,0);
      INSERT INTO game_consumables VALUES('40000000-0000-4000-8000-000000000001','stone','Qara Almaz',10,0);
      INSERT INTO player_consumables VALUES('50000000-0000-4000-8000-000000000001',auth.uid(),'stone','40000000-0000-4000-8000-000000000001');`);
    const result = await db.query<{ result: { success: boolean; total_pct: number } }>("SELECT forge_item('30000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001') result");
    expect(result.rows[0]?.result).toMatchObject({ success: true, total_pct: 10 });
    expect((await db.query<{ gold: number }>("SELECT gold FROM profiles")).rows[0]?.gold).toBe(900);
    expect((await db.query("SELECT * FROM player_consumables")).rows).toHaveLength(0);
    expect((await db.query<{ enhancement_count: number }>("SELECT enhancement_count FROM player_items")).rows[0]?.enhancement_count).toBe(1);
    await expect(db.query("SELECT forge_item('30000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001')")).rejects.toThrow("Almaz daş tapılmadı");
    await db.exec("INSERT INTO player_consumables VALUES('50000000-0000-4000-8000-000000000002',auth.uid(),'stone','40000000-0000-4000-8000-000000000001');");
    const second = await db.query<{ result: { success: boolean; total_pct: number } }>("SELECT forge_item('30000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002') result");
    expect(second.rows[0]?.result).toMatchObject({ success: true, total_pct: 20 });
    expect((await db.query<{ gold: number }>("SELECT gold FROM profiles")).rows[0]?.gold).toBe(800);
    expect((await db.query<{ enhancement_count: number }>("SELECT enhancement_count FROM player_items")).rows[0]?.enhancement_count).toBe(2);
    expect((await db.query("SELECT * FROM player_consumables")).rows).toHaveLength(0);
    const compound = await db.query<{ steps: number[]; result: number }>("SELECT enhancement_steps steps,public.enhanced_stat(1000,enhancement_pct,enhancement_steps) result FROM player_items");
    expect(compound.rows[0]).toEqual({ steps: [10, 10], result: 1210 });
    const capped = await db.query<{ ten: number; five: number }>("SELECT public.enhanced_stat(2600,120,'[10,10,10,10,10,10,10,10,10,10,10,10]'::jsonb) ten,public.enhanced_stat(2600,120,(SELECT jsonb_agg(5) FROM generate_series(1,24))) five");
    expect(capped.rows[0]).toEqual({ ten: 8163, five: 8386 });
    await db.exec("UPDATE player_items SET enhancement_pct=90,enhancement_count=9,enhancement_steps='[10,10,10,10,10,10,10,10,10]'; UPDATE profiles SET gold=1000; UPDATE game_consumables SET success_pct=100; INSERT INTO player_consumables VALUES('50000000-0000-4000-8000-000000000003',auth.uid(),'stone','40000000-0000-4000-8000-000000000001');");
    const tenth = await db.query<{ result: { success: boolean; total_pct: number } }>("SELECT forge_item('30000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000003') result");
    expect(tenth.rows[0]?.result).toMatchObject({ success: true, total_pct: 100 });
    expect((await db.query<{ gold: number }>("SELECT gold FROM profiles")).rows[0]?.gold).toBe(900);
  });
});