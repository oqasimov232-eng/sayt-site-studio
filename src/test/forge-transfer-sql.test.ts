import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { forgeTransferPct } from "@/lib/consumable-rules";

const db = new PGlite();
const owner = "10000000-0000-4000-8000-000000000001";
const other = "10000000-0000-4000-8000-000000000002";
const target = "20000000-0000-4000-8000-000000000001";
const donor = "20000000-0000-4000-8000-000000000002";
describe("owned-item forge transfer", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
      CREATE FUNCTION assert_game_access() RETURNS void LANGUAGE plpgsql AS $$ BEGIN END $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY,gold integer);
      CREATE TABLE game_items(id uuid PRIMARY KEY,price_gold integer,damage_min integer,damage_max integer,hp integer,defense integer);
      CREATE TABLE game_consumables(id uuid PRIMARY KEY,kind text,name text,boost_pct integer,success_pct integer);
      CREATE TABLE player_consumables(id uuid PRIMARY KEY,user_id uuid,kind text,consumable_id uuid);
      CREATE TABLE player_items(id uuid PRIMARY KEY,user_id uuid,item_id uuid,equipped boolean DEFAULT false,on_auction boolean DEFAULT false,enhancement_pct integer DEFAULT 0,enhancement_count integer DEFAULT 0,stats jsonb);
      CREATE TABLE mob_battles(user_id uuid,status text);
      CREATE FUNCTION public.enhanced_stat(_base integer,_pct integer) RETURNS integer LANGUAGE sql IMMUTABLE AS $$ SELECT CASE WHEN _base=0 THEN 0 ELSE round(_base*(100+_pct)/100.0)::integer END $$;`);
    await db.exec(readFileSync("drizzle/migrations/0200_forge_with_owned_item.sql", "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0219_forge_compound_live_stats.sql", "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0222_forge_live_growth_capped_at_120.sql", "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0223_forge_live_growth_without_ceiling.sql", "utf8"));
  }, 30000);
  beforeEach(async () => {
    await db.exec(`TRUNCATE profiles,game_items,player_items,mob_battles;
      SELECT set_config('test.uid','${owner}',false);
      INSERT INTO profiles VALUES('${owner}',1000),('${other}',1000);
      INSERT INTO game_items VALUES('${target}',100,10,20,0,5);
      INSERT INTO player_items(id,user_id,item_id,enhancement_pct,stats) VALUES('${target}','${owner}','${target}',0,'{"damage_min":15,"crit":190,"pct":{"crit":24}}'),('${donor}','${owner}','${target}',10,null);`);
  });
  afterAll(async () => { await db.close(); });
  async function transfer() { return (await db.query<{ result: { success: boolean; added_pct: number; total_pct: number; gold_spent: number } }>("SELECT forge_with_item($1,$2) result", [target, donor])).rows[0]?.result; }
  async function state() { return { items: (await db.query("SELECT * FROM player_items ORDER BY id")).rows, profiles: (await db.query("SELECT * FROM profiles ORDER BY id")).rows }; }
  it.each([[5,2],[10,4],[120,48],[7,2]] as const)("transfers %i%% as %i%% with guaranteed success", async (pct, added) => {
    await db.query("UPDATE player_items SET enhancement_pct=$1 WHERE id=$2", [pct,donor]);
    expect(forgeTransferPct(pct)).toBe(added);
    expect(await transfer()).toMatchObject({ success: true, added_pct: added, total_pct: added });
  });
  it("charges exactly the target shop price and permanently consumes only the donor", async () => {
    expect(await transfer()).toMatchObject({ gold_spent: 100 });
    expect((await db.query<{ gold: number }>("SELECT gold FROM profiles WHERE id=$1",[owner])).rows[0]?.gold).toBe(900);
    expect((await db.query("SELECT id FROM player_items")).rows).toEqual([{ id: target }]);
    expect((await db.query<{ gold: number }>("SELECT gold FROM profiles WHERE id=$1",[other])).rows[0]?.gold).toBe(1000);
  });
  it("adds to existing enhancement without changing rolled or tactical stats", async () => {
    await db.query("UPDATE player_items SET enhancement_pct=20,enhancement_count=2 WHERE id=$1",[target]);
    expect(await transfer()).toMatchObject({ total_pct: 24 });
    const row = (await db.query<{ enhancement_count: number; stats: unknown }>("SELECT enhancement_count,stats FROM player_items WHERE id=$1",[target])).rows[0];
    expect(row).toEqual({ enhancement_count: 3, stats: { damage_min: 15, crit: 190, pct: { crit: 24 } } });
  });
  it("compounds a donor step on the target's current live stat", async () => {
    await db.query("UPDATE player_items SET enhancement_pct=10,enhancement_steps='[10]' WHERE id=$1",[target]);
    expect(await transfer()).toMatchObject({ total_pct: 14 });
    const row = await db.query<{ steps: number[]; result: number }>("SELECT enhancement_steps steps,public.enhanced_stat(1000,enhancement_pct,enhancement_steps) result FROM player_items WHERE id=$1",[target]);
    expect(row.rows[0]).toEqual({ steps: [10, 4], result: 1144 });
  });
  it("allows exactly 120 percent", async () => {
    await db.query("UPDATE player_items SET enhancement_pct=116 WHERE id=$1",[target]);
    expect(await transfer()).toMatchObject({ total_pct: 120 });
  });
  it.each([target,donor])("rejects someone else's item %s atomically", async id => {
    await db.query("UPDATE player_items SET user_id=$1 WHERE id=$2",[other,id]);
    const before = await state(); await expect(transfer()).rejects.toThrow("öz çantanızda"); expect(await state()).toEqual(before);
  });
  it.each([target,donor])("rejects equipped item %s atomically", async id => {
    await db.query("UPDATE player_items SET equipped=true WHERE id=$1",[id]);
    const before = await state(); await expect(transfer()).rejects.toThrow("öz çantanızda"); expect(await state()).toEqual(before);
  });
  it.each([target,donor])("rejects auction/transfer-locked item %s atomically", async id => {
    await db.query("UPDATE player_items SET on_auction=true WHERE id=$1",[id]);
    const before = await state(); await expect(transfer()).rejects.toThrow("öz çantanızda"); expect(await state()).toEqual(before);
  });
  it("rejects exceeding 120 without spending anything", async () => {
    await db.query("UPDATE player_items SET enhancement_pct=117 WHERE id=$1",[target]);
    const before = await state(); await expect(transfer()).rejects.toThrow("120%"); expect(await state()).toEqual(before);
  });
  it("rejects insufficient gold without consuming the donor", async () => {
    await db.query("UPDATE profiles SET gold=99 WHERE id=$1",[owner]);
    const before = await state(); await expect(transfer()).rejects.toThrow("Qızıl kifayət"); expect(await state()).toEqual(before);
  });
  it("rejects using an item on itself", async () => {
    const before = await state(); await expect(db.query("SELECT forge_with_item($1,$1)",[target])).rejects.toThrow("fərqli"); expect(await state()).toEqual(before);
  });
  it.each([0,1,2,121])("rejects non-transferable donor %i percent", async pct => {
    await db.query("UPDATE player_items SET enhancement_pct=$1 WHERE id=$2",[pct,donor]);
    const before = await state(); await expect(transfer()).rejects.toThrow("ən azı"); expect(await state()).toEqual(before);
  });
  it("rejects repeated consumption without a second charge", async () => {
    await transfer(); const before = await state(); await expect(transfer()).rejects.toThrow("öz çantanızda"); expect(await state()).toEqual(before);
  });
  it("rejects active mob combat", async () => {
    await db.query("INSERT INTO mob_battles VALUES($1,'active')",[owner]);
    const before = await state(); await expect(transfer()).rejects.toThrow("döyüşü tamamlayın"); expect(await state()).toEqual(before);
  });
  it("rejects an absent caller", async () => {
    await db.exec("SELECT set_config('test.uid','',false)");
    const before = await state(); await expect(transfer()).rejects.toThrow("Giriş tələb"); expect(await state()).toEqual(before);
  });
  it("denies anonymous execution", async () => {
    const result = await db.query<{ allowed: boolean }>("SELECT has_function_privilege('anon','forge_with_item(uuid,uuid)','EXECUTE') allowed");
    expect(result.rows[0]?.allowed).toBe(false);
  });
  it("keeps zero primary stats unenhanceable", async () => {
    await db.exec("UPDATE game_items SET damage_min=0,damage_max=0,hp=0,defense=0");
    await db.query("UPDATE player_items SET stats=null WHERE id=$1",[target]);
    const before = await state(); await expect(transfer()).rejects.toThrow("əsas parametri yoxdur"); expect(await state()).toEqual(before);
  });
});