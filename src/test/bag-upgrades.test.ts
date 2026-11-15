import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, afterAll, describe, expect, it } from "vitest";
import { activeBagCapacity, bagPlans } from "@/lib/bag-rules";

const db = new PGlite();
const uid = "10000000-0000-4000-8000-000000000001";
const item = "20000000-0000-4000-8000-000000000001";
describe("monthly bag purchases and inventory", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY,gold integer,brilliant integer);
      CREATE TABLE game_items(id uuid PRIMARY KEY,slot text);
      CREATE TABLE vip_castle_runs(id uuid PRIMARY KEY,user_id uuid,claimed_at timestamptz,finishes_at timestamptz);
      CREATE TABLE player_items(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,item_id uuid,equipped boolean DEFAULT false,on_auction boolean DEFAULT false,vip_castle_run_id uuid);
      CREATE TABLE player_consumables(id uuid DEFAULT gen_random_uuid(),user_id uuid,kind text,on_auction boolean DEFAULT false);
      CREATE FUNCTION buy_item(_item uuid) RETURNS void LANGUAGE plpgsql AS $$ DECLARE cnt int; BEGIN SELECT bag_item_count(auth.uid()) INTO cnt; IF cnt >= 24 THEN RAISE EXCEPTION 'Çanta doludur (24)'; END IF; INSERT INTO player_items(user_id,item_id) VALUES(auth.uid(),_item); END $$;
      CREATE FUNCTION unequip_item(_id uuid) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF bag_item_count(auth.uid())>=24 THEN RAISE EXCEPTION 'Çanta doludur (24)'; END IF; UPDATE player_items SET equipped=false WHERE id=_id; END $$;`);
    await db.exec(readFileSync("drizzle/migrations/0080_monthly_bag_upgrades.sql", "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0081_bag_upgrade_read_only_grants.sql", "utf8"));
    await db.exec(`CREATE TRIGGER capacity_items BEFORE INSERT OR UPDATE ON player_items FOR EACH ROW EXECUTE FUNCTION guard_bag_capacity();
      CREATE TRIGGER capacity_stones BEFORE INSERT OR UPDATE ON player_consumables FOR EACH ROW EXECUTE FUNCTION guard_bag_capacity();`);
  }, 30000);
  beforeEach(async () => {
    await db.exec(`TRUNCATE player_items,player_consumables,player_bag_upgrades,profiles,game_items,vip_castle_runs;
      SELECT set_config('test.uid','${uid}',false);
      INSERT INTO profiles VALUES('${uid}',200000,500);
      INSERT INTO game_items VALUES('${item}','sword');`);
  });
  afterAll(async () => { await db.close(); });
  it.each([
    [34,150000,500], [50,100000,500], [150,200000,400], [200,200000,350],
  ])("capacity %i charges the exact approved price", async (capacity,gold,brilliant) => {
    await db.exec(`SELECT buy_bag_upgrade(${capacity})`);
    expect((await db.query("SELECT gold,brilliant FROM profiles")).rows[0]).toEqual({gold,brilliant});
    expect((await db.query("SELECT capacity,round(extract(epoch FROM expires_at-purchased_at)/86400)::int AS days FROM player_bag_upgrades")).rows[0]).toEqual({capacity,days:30});
  });
  it("rejects insufficient gold without creating an upgrade", async () => {
    await db.exec("UPDATE profiles SET gold=49999");
    await expect(db.exec("SELECT buy_bag_upgrade(34)")).rejects.toThrow("Qızıl kifayət etmir");
    expect((await db.query("SELECT count(*)::int AS n FROM player_bag_upgrades")).rows[0]).toEqual({n:0});
  });
  it("rejects insufficient Brilliant without deducting gold", async () => {
    await db.exec("UPDATE profiles SET brilliant=99");
    await expect(db.exec("SELECT buy_bag_upgrade(150)")).rejects.toThrow("Brilliant kifayət etmir");
    expect((await db.query("SELECT gold,brilliant FROM profiles")).rows[0]).toEqual({gold:200000,brilliant:99});
  });
  it("cannot buy an arbitrary capacity", async () => {
    await expect(db.exec("SELECT buy_bag_upgrade(999)")).rejects.toThrow("Yanlış çanta tutumu");
  });
  it("requires a signed-in caller", async () => {
    await db.exec("SELECT set_config('test.uid','',false)");
    await expect(db.exec("SELECT buy_bag_upgrade(34)")).rejects.toThrow("Giriş tələb olunur");
  });
  it("same-capacity renewal preserves the remaining paid time", async () => {
    await db.exec("SELECT buy_bag_upgrade(150); SELECT buy_bag_upgrade(150)");
    expect((await db.query("SELECT round(extract(epoch FROM expires_at-now())/86400)::int AS days FROM player_bag_upgrades")).rows[0]).toEqual({days:60});
  });
  it("does not shrink an active bag", async () => {
    await db.exec("SELECT buy_bag_upgrade(200)");
    await expect(db.exec("SELECT buy_bag_upgrade(34)")).rejects.toThrow("Aktiv çantanı kiçiltmək olmaz");
  });
  it("allows 34 items through the actual shop gate and blocks the 35th", async () => {
    await db.exec("SELECT buy_bag_upgrade(34)");
    for (let i=0;i<34;i++) await db.exec(`SELECT buy_item('${item}')`);
    await expect(db.exec(`SELECT buy_item('${item}')`)).rejects.toThrow("Çanta doludur");
    expect((await db.query(`SELECT bag_item_count('${uid}') AS n`)).rows[0]).toEqual({n:34});
  });
  it("expiry returns to 24 without deleting 34 existing items or blocking wear", async () => {
    await db.exec(`SELECT buy_bag_upgrade(34); INSERT INTO player_items(user_id,item_id) SELECT '${uid}','${item}' FROM generate_series(1,34);
      UPDATE player_bag_upgrades SET expires_at=now();`);
    expect((await db.query(`SELECT player_bag_capacity('${uid}') AS capacity,bag_item_count('${uid}') AS n`)).rows[0]).toEqual({capacity:24,n:34});
    await expect(db.exec(`INSERT INTO player_consumables(user_id,kind) VALUES('${uid}','stone')`)).rejects.toThrow("Çanta doludur");
    await db.exec("UPDATE player_items SET equipped=true WHERE id=(SELECT id FROM player_items LIMIT 1)");
    expect((await db.query(`SELECT bag_item_count('${uid}') AS n`)).rows[0]).toEqual({n:33});
  });
  it("counts stones but excludes equipped items, potions and auction lots", async () => {
    await db.exec(`INSERT INTO player_items(user_id,item_id,equipped,on_auction) VALUES('${uid}','${item}',true,false),('${uid}','${item}',false,true),('${uid}','${item}',false,false);
      INSERT INTO player_consumables(user_id,kind,on_auction) VALUES('${uid}','stone',false),('${uid}','stone',true),('${uid}','potion',false);`);
    expect((await db.query(`SELECT bag_item_count('${uid}') AS n`)).rows[0]).toEqual({n:2});
  });
  it("preserves the verified VIP expedition overflow exception", async () => {
    const run="30000000-0000-4000-8000-000000000001";
    await db.exec(`INSERT INTO player_items(user_id,item_id) SELECT '${uid}','${item}' FROM generate_series(1,24);
      INSERT INTO vip_castle_runs VALUES('${run}','${uid}',null,now()); SELECT set_config('app.vip_castle_reward','${run}',false);
      INSERT INTO player_items(user_id,item_id,vip_castle_run_id) VALUES('${uid}','${item}','${run}');`);
    expect((await db.query(`SELECT bag_item_count('${uid}') AS n`)).rows[0]).toEqual({n:25});
  });
  it("players can read only their own upgrade and cannot write it directly", async () => {
    expect((await db.query("SELECT has_table_privilege('authenticated','player_bag_upgrades','SELECT') AS read, has_table_privilege('authenticated','player_bag_upgrades','UPDATE') AS write,has_function_privilege('anon','buy_bag_upgrade(integer)','EXECUTE') AS anon")).rows[0]).toEqual({read:true,write:false,anon:false});
    await db.exec("SELECT buy_bag_upgrade(34); SET ROLE authenticated; SELECT set_config('test.uid','40000000-0000-4000-8000-000000000001',false)");
    try { expect((await db.query("SELECT * FROM player_bag_upgrades")).rows).toEqual([]); }
    finally { await db.exec("RESET ROLE"); }
  });
  it("visible capacity expires at the exact server-time boundary", () => {
    const status={capacity:150,count:30,expires_at:"2026-12-15T13:00:00Z",server_now:0};
    const end=Date.parse(status.expires_at);
    expect(activeBagCapacity(status,end-1)).toBe(150);
    expect(activeBagCapacity(status,end)).toBe(24);
    expect(bagPlans.map(p=>[p.capacity,p.amount,p.currency])).toEqual([[34,50000,"gold"],[50,100000,"gold"],[150,100,"brilliant"],[200,150,"brilliant"]]);
  });
});