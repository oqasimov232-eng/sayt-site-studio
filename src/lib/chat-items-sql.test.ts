import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, describe, expect, it } from "vitest";

const owner = "00000000-0000-4000-8000-000000000001";
const viewer = "00000000-0000-4000-8000-000000000002";
const general = "00000000-0000-4000-8000-000000000011";
const forged = "00000000-0000-4000-8000-000000000012";
const clan = "00000000-0000-4000-8000-000000000013";
const mail = "00000000-0000-4000-8000-000000000014";
const stranger = "00000000-0000-4000-8000-000000000003";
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
    CREATE TABLE profiles(id uuid,login text,gold integer DEFAULT 0);
    CREATE TABLE chat_messages(id uuid,user_id uuid,body text);
    CREATE TABLE player_mail(id uuid,sender_id uuid,recipient_id uuid,body text);
    CREATE TABLE clan_chat_messages(id uuid,user_id uuid,body text,clan_id uuid);
    CREATE TABLE clan_members(user_id uuid,clan_id uuid);
    CREATE TABLE game_items(id uuid,name text,level int,icon_url text,slot text DEFAULT 'sword',damage_min int DEFAULT 6,damage_max int DEFAULT 7,hp int DEFAULT 50,defense int DEFAULT 3,crit int DEFAULT 20,anti_crit int DEFAULT 20,dodge int DEFAULT 20,anti_dodge int DEFAULT 20);
    CREATE TABLE player_items(item_no bigint,user_id uuid,item_id uuid,rarity text,stats jsonb,enhancement_pct int DEFAULT 0,finder_id uuid,price_paid int DEFAULT 0,enhancement_count int DEFAULT 0);
    CREATE TABLE game_consumables(id uuid,kind text,name text,icon_url text,description text,boost_pct int,success_pct int,price_brilliant int);
    CREATE TABLE player_consumables(item_no bigint,user_id uuid,consumable_id uuid);
    INSERT INTO profiles(id,login) VALUES('${owner}','Sahib'),('${viewer}','Oxucu');
    INSERT INTO game_items(id,name,level,icon_url) VALUES('${owner}','Qılınc',2,'');
    INSERT INTO player_items(item_no,user_id,item_id,rarity,stats,enhancement_pct,finder_id,price_paid) VALUES(123,'${owner}','${owner}','green','{"crit":24,"pct":{"crit":20}}',10,'${owner}',500),(124,'${owner}','${owner}','blue',NULL,0,NULL,0);
    INSERT INTO game_consumables VALUES('${owner}','stone','Almaz','','Daş',5,80,10),('${viewer}','potion','Məcun','','Məcun',10,0,20);
    INSERT INTO player_consumables VALUES(1100000,'${owner}','${owner}'),(1100001,'${owner}','${viewer}');
    INSERT INTO chat_messages VALUES('${general}','${owner}','[123] [1100000] [1100001]'),('${forged}','${viewer}','[124]');
    INSERT INTO clan_chat_messages VALUES('${clan}','${owner}','[124]','${owner}');
    INSERT INTO player_mail VALUES('${mail}','${owner}','${viewer}','[124] [1100000] [1100001]');`);
  await db.exec("ALTER TABLE game_consumables ADD COLUMN potion_stat text DEFAULT 'hp'");
  await db.exec(readFileSync("drizzle/migrations/0122_chat_item_references.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0135_chat_mail_item_pages.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0136_shared_item_finder_consistency.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0137_shared_item_display_rules.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0142_chat_heal_potion_instant_details.sql", "utf8"));
  await db.exec("ALTER TABLE player_items ADD COLUMN bound_to uuid");
  await db.exec(readFileSync("drizzle/migrations/0143_chat_item_owner_only_when_bound.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0144_chat_item_finder_above_owner.sql", "utf8"));
  await db.exec(`ALTER TABLE player_items ADD COLUMN id uuid DEFAULT gen_random_uuid();
    ALTER TABLE player_items ADD COLUMN equipped boolean DEFAULT false;
    ALTER TABLE player_items ADD COLUMN on_auction boolean DEFAULT false;
    ALTER TABLE player_consumables ADD COLUMN id uuid DEFAULT gen_random_uuid();
    CREATE TABLE item_transfers(kind text,owned_id uuid,owned_ids uuid[] DEFAULT '{}',sender_id uuid,status text);
    CREATE TABLE auction_lots(kind text,owned_id uuid,seller_id uuid,status text);`);
  await db.exec(readFileSync("drizzle/migrations/0148_persistent_rarity_sale_rates_and_shared_transfer_links.sql", "utf8"));
  await db.query("select set_config('test.uid',$1,false)", [viewer]);
});
afterAll(async () => { await db.close(); });
describe("owner-shared chat item SQL", () => {
  it("shows the finder line above the owner line in shared item details", async () => {
    const lines = (await read(general, 123))[0]?.detail?.lines.map(l => l.label) ?? [];
    expect(lines.indexOf("Tapıb")).toBeGreaterThan(-1);
    expect(lines.indexOf("Məxsusdur")).toBeGreaterThan(-1);
    expect(lines.indexOf("Tapıb")).toBeLessThan(lines.indexOf("Məxsusdur"));
  });
  it("preserves Force as the origin of starter items in private mail", async () => {
    expect((await read(mail, 124))[0]?.detail?.lines.find(l => l.label === "Tapıb")?.value).toBe("Force");
  });
  it("preserves Force as the finder of purchased items in chat", async () => {
    await db.exec(`INSERT INTO player_items(item_no,user_id,item_id,rarity,price_paid) VALUES(125,'${owner}','${owner}','normal',500);
      UPDATE chat_messages SET body=body||' [125]' WHERE id='${general}';`);
    expect((await read(general, 125))[0]?.detail?.lines.find(l => l.label === "Tapıb")?.value).toBe("Force");
    await db.exec(`UPDATE chat_messages SET body=replace(body,' [125]','') WHERE id='${general}';`);
  });
  it("allows both mail participants to view all sender-owned product kinds", async () => {
    expect((await read(mail)).map(r => r.kind).sort()).toEqual(["item", "potion", "stone"]);
    await db.query("select set_config('test.uid',$1,false)", [owner]);
    expect((await read(mail, 124))[0]?.detail).not.toBeNull();
    await db.query("select set_config('test.uid',$1,false)", [viewer]);
  });
  it("omits enhancement data when the item has no enhancement", async () => {
    const lines = (await read(mail, 124))[0]?.detail?.lines;
    expect(lines).toBeDefined();
    expect(lines?.some(l => l.label === "Gücləndirilib")).toBe(false);
  });
  it("retains actual enhancement data", async () => {
    await db.exec("UPDATE player_items SET enhancement_count=2 WHERE item_no=123");
    expect((await read(general, 123))[0]?.detail?.lines.find(l => l.label === "Gücləndirilib")?.value).toBe("+2 (10%)");
  });
  it.each(["sword", "ring", "helmet", "armor", "shield", "belt", "boots", "amulet"])("limits damage disclosure by item slot: %s", async slot => {
    await db.query("UPDATE game_items SET slot=$1 WHERE id=$2", [slot, owner]);
    for (const [message, number] of [[general, 123], [mail, 124]] as const) {
      const lines = (await read(message, number))[0]?.detail?.lines;
      expect(lines).toBeDefined();
      expect(lines?.filter(l => l.label.startsWith("Zərbə")).length).toBe(["sword", "ring"].includes(slot) ? 2 : 0);
    }
    await db.exec("UPDATE game_items SET slot='sword'");
  });
  it("does not expose private-mail items to a third player who knows the message ID", async () => {
    await db.query("select set_config('test.uid',$1,false)", [stranger]);
    expect(await read(mail, 124)).toEqual([]);
    await db.query("select set_config('test.uid',$1,false)", [viewer]);
  });
  it("rejects guessed item IDs even inside a visible private message", async () => {
    expect(await read(mail, 123)).toEqual([]);
  });
  it("includes the original finder and price in the shared item presentation", async () => {
    const item = (await read(general, 123))[0];
    expect(item?.detail?.lines.find(l => l.label === "Tapıb")?.value).toBe("Sahib");
    expect(item?.detail?.lines.find(l => l.label === "Qiymət")?.value).toBe("500 Qızıl");
  });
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
  it("does not expose an item after an unverified ownership change", async () => {
    await db.exec(`UPDATE player_items SET user_id='${viewer}' WHERE item_no=123`);
    expect((await read(general)).some(r => r.no === "123")).toBe(false);
    await db.exec(`UPDATE player_items SET user_id='${owner}' WHERE item_no=123`);
  });
  it("keeps a shared item readable after an accepted gift and preserves unbound ownership", async () => {
    await db.exec(`INSERT INTO item_transfers(kind,owned_id,sender_id,status) SELECT 'item',id,'${owner}','accepted' FROM player_items WHERE item_no=123;
      UPDATE player_items SET user_id='${viewer}' WHERE item_no=123;`);
    expect((await read(general,123))[0]?.rarity).toBe("green");
    expect((await read(general,123))[0]?.detail?.lines.find(l => l.label === "Məxsusdur")?.value).toBe("");
  });
  it("keeps private-mail item links readable after a sold auction", async () => {
    await db.exec(`INSERT INTO auction_lots SELECT 'item',id,'${owner}','sold' FROM player_items WHERE item_no=124;
      UPDATE player_items SET user_id='${viewer}' WHERE item_no=124;`);
    expect((await read(mail,124))[0]?.no).toBe("124");
  });
  it("keeps shared consumable links readable after accepted transfers", async () => {
    await db.exec(`INSERT INTO item_transfers(kind,owned_ids,sender_id,status) SELECT 'potion',array[id],'${owner}','accepted' FROM player_consumables WHERE item_no=1100001;
      UPDATE player_consumables SET user_id='${viewer}' WHERE item_no=1100001;`);
    expect((await read(mail,1100001))[0]?.kind).toBe("potion");
  });
  it("assigns normal items exactly 50 percent even when another rate is supplied", async () => {
    await db.exec(`INSERT INTO player_items(item_no,user_id,item_id,rarity,sell_percent,price_paid) VALUES(200,'${viewer}','${owner}','normal',99,1000)`);
    expect((await db.query<{ rate: number }>("SELECT sell_percent rate FROM player_items WHERE item_no=200")).rows[0]?.rate).toBe(50);
  });
  it.each([['blue',55,65],['green',65,75]] as const)("assigns %s items once within the required range", async (rarity,min,max) => {
    await db.query("INSERT INTO player_items(item_no,user_id,item_id,rarity,price_paid) SELECT n,$1,$2,$3,1000 FROM generate_series($4::int,$4::int+99) n", [viewer,owner,rarity,min*100]);
    const rows = (await db.query<{ rate:number }>("SELECT sell_percent rate FROM player_items WHERE rarity=$1",[rarity])).rows;
    expect(rows.length).toBeGreaterThanOrEqual(100);
    expect(rows.every(r => r.rate>=min && r.rate<=max)).toBe(true);
    const before = rows.map(r => r.rate);
    await db.query("UPDATE player_items SET sell_percent=99 WHERE rarity=$1",[rarity]);
    expect((await db.query<{ rate:number }>("SELECT sell_percent rate FROM player_items WHERE rarity=$1",[rarity])).rows.map(r => r.rate)).toEqual(before);
  });
  it("credits exactly the saved sale quote and prevents selling twice", async () => {
    await db.exec(`INSERT INTO player_items(item_no,user_id,item_id,rarity,price_paid) VALUES(201,'${viewer}','${owner}','green',1001)`);
    const item = (await db.query<{ id:string; rate:number }>("SELECT id,sell_percent rate FROM player_items WHERE item_no=201")).rows[0];
    if (!item) throw new Error("Missing sale fixture");
    const balance = async () => (await db.query<{ gold:number }>("SELECT gold FROM profiles WHERE id=$1",[viewer])).rows[0]?.gold ?? 0;
    const before = await balance();
    await db.query("SELECT sell_item($1)",[item.id]);
    expect(await balance()).toBe(before+Math.floor(1001*item.rate/100));
    await expect(db.query("SELECT sell_item($1)",[item.id])).rejects.toThrow("Eşya satıla bilmədi");
    expect(await balance()).toBe(before+Math.floor(1001*item.rate/100));
  });
  it("rejects signed-out reads", async () => {
    await db.query("select set_config('test.uid','',false)");
    await expect(read(general)).rejects.toThrow("Oyuna daxil olun");
  });
});