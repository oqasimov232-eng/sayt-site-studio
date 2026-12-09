import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { BAG_PAGE_SIZE, newestFirst, paginate } from "@/lib/list-rules";

const db = new PGlite();
beforeAll(async () => {
  await db.exec(`CREATE TABLE player_items (
    id text PRIMARY KEY, user_id text, slot text, equipped boolean,
    on_auction boolean DEFAULT false, created_at timestamptz, bagged_at timestamptz
  );`);
  await db.exec(readFileSync("drizzle/migrations/0192_unequipped_item_bag_arrival.sql", "utf8"));
  await db.exec(`CREATE TRIGGER player_items_bagged_at BEFORE INSERT OR UPDATE ON player_items
    FOR EACH ROW EXECUTE FUNCTION set_item_bagged_at();`);
}, 30000);
afterAll(async () => { await db.close(); });

async function seed() {
  await db.exec(`TRUNCATE player_items;
    INSERT INTO player_items(id,user_id,slot,equipped,created_at)
    SELECT 'bag-' || n,'owner','ring',false,'2026-12-08'::timestamptz FROM generate_series(1,12) n;
    INSERT INTO player_items(id,user_id,slot,equipped,created_at)
    VALUES ('old','owner','sword',true,'2026-01-01'), ('new','owner','sword',false,'2026-12-08');
    UPDATE player_items SET bagged_at='2026-12-08';
    UPDATE player_items SET bagged_at='2026-01-01' WHERE id='old';`);
}

async function firstBagItem() {
  const result = await db.query<{ id: string; bagged_at: string; created_at: string }>(
    "SELECT id,bagged_at::text,created_at::text FROM player_items WHERE NOT equipped",
  );
  return paginate(newestFirst(result.rows), 1, BAG_PAGE_SIZE).rows[0]?.id;
}

it("puts a removed old item first on bag page one", async () => {
  await seed();
  await db.exec("UPDATE player_items SET equipped=false WHERE id='old' AND user_id='owner'");
  expect(await firstBagItem()).toBe("old");
  const result = await db.query<{ fresh: boolean }>("SELECT bagged_at > '2026-12-08'::timestamptz AS fresh FROM player_items WHERE id='old'");
  expect(result.rows[0]?.fresh).toBe(true);
});

it("puts the displaced item first when another item is equipped in its slot", async () => {
  await seed();
  await db.exec(`UPDATE player_items SET equipped=true WHERE id='new';
    UPDATE player_items SET equipped=false WHERE user_id='owner' AND equipped AND slot='sword' AND id<>'new';`);
  expect(await firstBagItem()).toBe("old");
  const result = await db.query<{ equipped: boolean }>("SELECT equipped FROM player_items WHERE id='new'");
  expect(result.rows[0]?.equipped).toBe(true);
});

it("keeps arrival time unchanged for unrelated updates", async () => {
  await seed();
  await db.exec("UPDATE player_items SET slot='helmet' WHERE id='bag-1'");
  const result = await db.query<{ unchanged: boolean }>("SELECT bagged_at='2026-12-08'::timestamptz AS unchanged FROM player_items WHERE id='bag-1'");
  expect(result.rows[0]?.unchanged).toBe(true);
});