import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, describe, expect, it } from "vitest";

const owner = "00000000-0000-4000-8000-000000000001";
const viewer = "00000000-0000-4000-8000-000000000002";
const general = "00000000-0000-4000-8000-000000000011";
const forged = "00000000-0000-4000-8000-000000000012";
const clan = "00000000-0000-4000-8000-000000000013";
const db = new PGlite();
type Entry = { no: string; kind: string; rarity: string; detail: { lines: { label: string; value: string }[] } | null };
async function read(message: string, detail?: number) {
  const result = await db.query<{ result: Entry[] }>("select public.chat_item_references(array[$1::uuid],$2::bigint) result", [message, detail ?? null]);
  return result.rows[0]?.result ?? [];
}
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
    CREATE FUNCTION public.assert_game_access() RETURNS void LANGUAGE sql AS $$ SELECT $$;
    CREATE FUNCTION public.enhanced_stat(integer,integer) RETURNS integer LANGUAGE sql AS $$ SELECT floor($1*(1+$2/100.0))::integer $$;
    CREATE TABLE profiles(id uuid,login text);
    CREATE TABLE chat_messages(id uuid,user_id uuid,body text);
    CREATE TABLE clan_chat_messages(id uuid,user_id uuid,body text,clan_id uuid);
    CREATE TABLE clan_members(user_id uuid,clan_id uuid);
    CREATE TABLE game_items(id uuid,name text,level int,icon_url text,damage_min int DEFAULT 6,damage_max int DEFAULT 7,hp int DEFAULT 50,defense int DEFAULT 3,crit int DEFAULT 20,anti_crit int DEFAULT 20,dodge int DEFAULT 20,anti_dodge int DEFAULT 20);
    CREATE TABLE player_items(item_no bigint,user_id uuid,item_id uuid,rarity text,stats jsonb,enhancement_pct int DEFAULT 0);
    CREATE TABLE game_consumables(id uuid,kind text,name text,icon_url text,description text,boost_pct int,success_pct int,price_brilliant int);
    CREATE TABLE player_consumables(item_no bigint,user_id uuid,consumable_id uuid);
    INSERT INTO profiles VALUES('${owner}','Sahib'),('${viewer}','Oxucu');
    INSERT INTO game_items(id,name,level,icon_url) VALUES('${owner}','Qılınc',2,'');
    INSERT INTO player_items VALUES(123,'${owner}','${owner}','green','{"crit":24,"pct":{"crit":20}}',10),(124,'${owner}','${owner}','blue',NULL,0);
    INSERT INTO game_consumables VALUES('${owner}','stone','Almaz','','Daş',5,80,10),('${viewer}','potion','Məcun','','Məcun',10,0,20);
    INSERT INTO player_consumables VALUES(1100000,'${owner}','${owner}'),(1100001,'${owner}','${viewer}');
    INSERT INTO chat_messages VALUES('${general}','${owner}','[123] [1100000] [1100001]'),('${forged}','${viewer}','[124]');
    INSERT INTO clan_chat_messages VALUES('${clan}','${owner}','[124]','${owner}');`);
  await db.exec(readFileSync("drizzle/migrations/0122_chat_item_references.sql", "utf8"));
  await db.query("select set_config('test.uid',$1,false)", [viewer]);
});
afterAll(async () => { await db.close(); });
describe("owner-shared chat item SQL", () => {
  it("reads all three product kinds with actual item rarity", async () => {
    const rows = await read(general);
    expect(rows.map(r => r.kind).sort()).toEqual(["item", "potion", "stone"]);
    expect(rows.find(r => r.no === "123")?.rarity).toBe("green");
    expect(rows.every(r => r.detail === null)).toBe(true);
  });
  it("does not expose an unshared private item when another player guesses its ID", async () => {
    expect(await read(forged)).toEqual([]);
  });
  it("blocks clan disclosures for nonmembers", async () => {
    expect(await read(clan)).toEqual([]);
  });
  it("permits the owner's clan disclosure only to clan members", async () => {
    await db.exec(`INSERT INTO clan_members VALUES('${viewer}','${owner}')`);
    expect((await read(clan))[0]?.no).toBe("124");
    await db.exec(`DELETE FROM clan_members WHERE user_id='${viewer}'`);
  });
  it("reads rolled stats and fresh enhancements rather than catalog-only values", async () => {
    const first = (await read(general, 123))[0];
    expect(first?.detail?.lines.find(l => l.label === "Krit")?.value).toBe("+24 | (20%)");
    expect(first?.detail?.lines.find(l => l.label === "Can")?.value).toBe("+55");
    await db.exec("UPDATE player_items SET enhancement_pct=20 WHERE item_no=123");
    expect((await read(general, 123))[0]?.detail?.lines.find(l => l.label === "Can")?.value).toBe("+60");
  });
  it("does not disclose the previous owner's private item after transfer", async () => {
    await db.exec(`UPDATE player_items SET user_id='${viewer}' WHERE item_no=123`);
    expect((await read(general)).some(r => r.no === "123")).toBe(false);
  });
  it("rejects signed-out reads", async () => {
    await db.query("select set_config('test.uid','',false)");
    await expect(read(general)).rejects.toThrow("Oyuna daxil olun");
  });
});