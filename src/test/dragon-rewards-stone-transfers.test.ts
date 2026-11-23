import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { dragonUnopenedBoxes } from "@/lib/dragon-rules";

const db = new PGlite();
const a = "10000000-0000-4000-8000-000000000001";
const b = "10000000-0000-4000-8000-000000000002";
const c = "10000000-0000-4000-8000-000000000003";
const stone = "20000000-0000-4000-8000-000000000001";
const first = "30000000-0000-4000-8000-000000000001";
const second = "30000000-0000-4000-8000-000000000002";
async function asUser(id: string) { await db.query("select set_config('test.user',$1,false)", [id]); }
async function send(quantity = 2, price = 0) { await db.query("select stone_transfer_send($1,$2,$3,$4)", [b, stone, quantity, price]); }
async function answer(action: string) {
  const row = (await db.query<{ id: string }>("select id from item_transfers where status='pending'")).rows[0];
  if (!row) throw new Error("Missing pending transfer");
  await db.query("select item_transfer_action($1,_id=>$2)", [action, row.id]);
}
async function pending() { return (await db.query<{ result: { id: string; damage: number; rewards: { box: number }[] }[] }>("select dragon_pending_rewards() result")).rows[0]?.result ?? []; }

beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.user',true),'')::uuid $$;
    CREATE FUNCTION assert_game_access() RETURNS void LANGUAGE sql AS $$ SELECT $$;
    CREATE TABLE profiles(id uuid PRIMARY KEY,login text,gold int DEFAULT 20000,brilliant int DEFAULT 100);
    CREATE TABLE game_items(id uuid PRIMARY KEY,name text,icon_url text);
    CREATE TABLE game_consumables(id uuid PRIMARY KEY,name text,icon_url text,kind text);
    CREATE TABLE player_items(id uuid PRIMARY KEY,user_id uuid,item_id uuid,equipped boolean,on_auction boolean,bound_to uuid,rarity text,bagged_at timestamptz);
    CREATE TABLE player_consumables(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,consumable_id uuid,kind text,on_auction boolean DEFAULT false);
    CREATE TABLE dragon_groups(id uuid PRIMARY KEY,name text,hp int,created_at timestamptz DEFAULT now());
    CREATE TABLE dragon_members(group_id uuid,user_id uuid,damage int,active boolean);
    CREATE TABLE dragon_rewards(group_id uuid,user_id uuid,box int,reward_name text,created_at timestamptz DEFAULT now());
    CREATE FUNCTION dragon_box_cost(b int) RETURNS int LANGUAGE sql AS $$ SELECT (ARRAY[3000,5000,10000,50000,70000])[b] $$;
    CREATE FUNCTION dragon_read(_group uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql AS $$ DECLARE result jsonb:='{}'; BEGIN RETURN result || jsonb_build_object('is_open',true); END $$;
    CREATE FUNCTION capacity_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF OLD.user_id<>NEW.user_id AND (SELECT count(*) FROM player_consumables WHERE user_id=NEW.user_id AND NOT on_auction)>=24 THEN RAISE EXCEPTION 'Çanta doludur'; END IF; RETURN NEW;
    END $$;
    CREATE TRIGGER capacity BEFORE UPDATE ON player_consumables FOR EACH ROW EXECUTE FUNCTION capacity_guard();`);
  await db.exec(readFileSync("drizzle/migrations/0111_item_transfers.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0118_dragon_rewards_and_stone_transfers.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0119_dragon_rewards_entry_reads.sql", "utf8"));
}, 30000);
afterAll(async () => db.close());
beforeEach(async () => {
  await db.exec(`TRUNCATE profiles,item_transfers,player_consumables,game_consumables,dragon_groups,dragon_members,dragon_rewards CASCADE;
    INSERT INTO profiles(id,login) VALUES('${a}','A'),('${b}','B'),('${c}','C');
    INSERT INTO game_consumables VALUES('${stone}','Ağ Almaz','data:image/png;base64,test','stone');
    INSERT INTO player_consumables(user_id,consumable_id,kind) SELECT '${a}','${stone}','stone' FROM generate_series(1,3);
    INSERT INTO dragon_groups(id,name,hp) VALUES('${first}','First',0),('${second}','Second',0);
    INSERT INTO dragon_members VALUES('${first}','${a}',70000,false),('${second}','${a}',70000,false);`);
  await asUser(a);
});

it("returns all won groups even after leaving and restoring the same account", async () => {
  await asUser(""); await asUser(a);
  expect((await pending()).map(g => g.id).sort()).toEqual([first, second]);
});
it("never exposes another player's pending boxes", async () => { await asUser(b); expect(await pending()).toEqual([]); });
it("never exposes live-dragon boxes", async () => { await db.exec("update dragon_groups set hp=1"); expect(await pending()).toEqual([]); });
it("keeps partially opened groups and removes fully opened groups without spending damage", async () => {
  await db.exec(`INSERT INTO dragon_rewards(group_id,user_id,box,reward_name) SELECT '${first}','${a}',b,'Reward' FROM generate_series(1,5) b;
    INSERT INTO dragon_rewards(group_id,user_id,box,reward_name) VALUES('${second}','${a}',1,'Reward');`);
  expect(await pending()).toEqual([expect.objectContaining({ id: second, damage: 70000, rewards: [expect.objectContaining({ box: 1 })] })]);
});
it("70,000 damage keeps all five boxes eligible and already opened boxes cannot reopen", () => {
  expect(dragonUnopenedBoxes(70000, 0, [])).toEqual([1,2,3,4,5]);
  expect(dragonUnopenedBoxes(70000, 0, [{ box: 1, reward_name: "Reward", created_at: "2026-11-23" }])).toEqual([2,3,4,5]);
});
it("entry reads include pending boxes but shot-room reads do not add the history read", async () => {
  expect((await db.query<{ result: { pending_rewards: unknown[] } }>("select dragon_read() result")).rows[0]?.result.pending_rewards).toHaveLength(2);
  expect((await db.query<{ result: { pending_rewards: unknown[] } }>("select dragon_read($1) result", [first])).rows[0]?.result.pending_rewards).toEqual([]);
});
it("sends two stones as a free gift and moves only those two on acceptance", async () => {
  await send();
  expect((await db.query("select kind,quantity,price from item_transfers")).rows[0]).toEqual({ kind: "stone", quantity: 2, price: 0 });
  await asUser(b); await answer("accept");
  expect((await db.query<{ n: number }>("select count(*)::int n from player_consumables where user_id=$1", [b])).rows[0]?.n).toBe(2);
  expect((await db.query<{ gold: number }>("select gold from profiles where id=$1", [b])).rows[0]?.gold).toBe(20000);
});
it("a 10,000 gold batch price is charged once, not once per stone", async () => {
  await send(2, 10000); await asUser(b); await answer("accept");
  expect((await db.query("select gold from profiles where id=$1", [a])).rows[0]).toEqual({ gold: 30000 });
  expect((await db.query("select gold from profiles where id=$1", [b])).rows[0]).toEqual({ gold: 10000 });
});
it.each([0,4])("rejects quantity %i without locking stones", async quantity => {
  await expect(send(quantity)).rejects.toThrow();
  expect((await db.query<{ n: number }>("select count(*)::int n from player_consumables where on_auction")).rows[0]?.n).toBe(0);
});
it("cannot send another player's stones", async () => { await asUser(b); await expect(db.query("select stone_transfer_send($1,$2,1,0)", [c,stone])).rejects.toThrow("almaz yoxdur"); });
it("only the recipient can accept and repeated acceptance cannot duplicate stones", async () => {
  await send(); await asUser(c); await expect(answer("accept")).rejects.toThrow("mümkün deyil");
  await asUser(b); await answer("accept");
  const transfer = (await db.query<{ id: string }>("select id from item_transfers")).rows[0];
  await expect(db.query("select item_transfer_action('accept',_id=>$1)", [transfer?.id])).rejects.toThrow("qüvvədə deyil");
  expect((await db.query<{ n: number }>("select count(*)::int n from player_consumables")).rows[0]?.n).toBe(3);
});
it.each(["decline","cancel","expired"])("returns every reserved stone on %s", async action => {
  await send();
  if (action === "expired") { await db.exec("update item_transfers set expires_at=now()-interval '1 second'"); await db.query("select item_transfer_action('refresh')"); }
  else { if (action === "decline") await asUser(b); await answer(action); }
  expect((await db.query<{ n: number }>("select count(*)::int n from player_consumables where user_id=$1 and not on_auction", [a])).rows[0]?.n).toBe(3);
});
it("rejects a full bag and rolls back both money and the entire batch", async () => {
  await db.exec(`INSERT INTO player_consumables(user_id,consumable_id,kind) SELECT '${b}','${stone}','stone' FROM generate_series(1,23);`);
  await send(2,10000); await asUser(b); await expect(answer("accept")).rejects.toThrow("Çanta doludur");
  expect((await db.query<{ n: number }>("select count(*)::int n from player_consumables where user_id=$1", [b])).rows[0]?.n).toBe(23);
  expect((await db.query("select gold from profiles where id=$1", [b])).rows[0]).toEqual({ gold: 20000 });
  expect((await db.query("select status from item_transfers")).rows[0]).toEqual({ status: "pending" });
});
it("does not allow a second pending batch", async () => { await send(1); await expect(send(1)).rejects.toThrow("cavabını gözləyin"); });
it("rejects anonymous calls and grants no player writes on transfers", async () => {
  await asUser(""); await expect(send()).rejects.toThrow("Daxil olun");
  expect((await db.query("select has_function_privilege('anon','stone_transfer_send(uuid,uuid,integer,integer)','EXECUTE') allowed, has_table_privilege('authenticated','item_transfers','UPDATE') writable")).rows[0]).toEqual({ allowed: false, writable: false });
});

async function withRollback(check: () => Promise<void>) {
  await db.exec("BEGIN");
  try {
    await db.exec(readFileSync("drizzle/migrations/0120_restore_previous_dragon_and_stone_behavior.sql", "utf8"));
    await check();
  } finally { await db.exec("ROLLBACK"); }
}
it("rollback removes cross-group box reads from both entry and room results", async () => {
  await withRollback(async () => {
    expect((await db.query("select dragon_read() result")).rows[0]).toEqual({ result: { is_open: true } });
    expect((await db.query("select dragon_read($1) result", [first])).rows[0]).toEqual({ result: { is_open: true } });
  });
});
it("rollback prevents new stone transfers without locking ownership", async () => {
  await withRollback(async () => {
    await expect(send()).rejects.toThrow("Almaz göndərmə geri götürülüb");
  });
  expect((await db.query<{ n: number }>("select count(*)::int n from player_consumables where on_auction")).rows[0]?.n).toBe(0);
  expect((await db.query<{ n: number }>("select count(*)::int n from item_transfers")).rows[0]?.n).toBe(0);
});
it("rollback preserves accepted stones, balances and opened boxes", async () => {
  await send(2,10000); await asUser(b); await answer("accept");
  await db.query("insert into dragon_rewards(group_id,user_id,box,reward_name) values($1,$2,1,'Reward')", [first,a]);
  const snapshot = async () => ({
    transfers: (await db.query("select * from item_transfers order by id")).rows,
    ownership: (await db.query("select * from player_consumables order by id")).rows,
    profiles: (await db.query("select * from profiles order by id")).rows,
    rewards: (await db.query("select * from dragon_rewards order by box")).rows,
  });
  const before = await snapshot();
  await withRollback(async () => { expect(await snapshot()).toEqual(before); });
});
it("send page lists stones above items", () => {
  const page = readFileSync("src/routes/_authenticated/item-send.$id.tsx", "utf8");
  const stones = page.indexOf('    {id !== user.id && <>\n      <h2 className="wap-title">Çantamdakı Almazlar</h2>');
  const items = page.indexOf('    {id === user.id ? <p className="game-inset">Özünüzə eşya göndərə bilməzsiniz.</p>');
  expect(stones).toBeGreaterThan(-1);
  expect(items).toBeGreaterThan(-1);
  expect(stones).toBeLessThan(items);
});