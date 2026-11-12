import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("completes old level-one players to eight worn slots, preserving equipment and skipping higher levels and repeat grants", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE TABLE profiles(id uuid PRIMARY KEY, level int);
      CREATE TABLE game_items(id uuid PRIMARY KEY,slot text,level int,in_shop boolean,price_gold int);
      CREATE TABLE player_items(user_id uuid,item_id uuid,equipped boolean,bound_to uuid,price_paid int,rarity text);
      INSERT INTO profiles VALUES ('10000000-0000-4000-8000-000000000001',1),('10000000-0000-4000-8000-000000000002',2);
    `);
    const uid = "10000000-0000-4000-8000-000000000001";
    const slots = ["helmet","armor","sword","amulet","ring","belt","gloves","boots"];
    for (const [index,slot] of slots.entries()) {
      await db.query("INSERT INTO game_items VALUES ($1,$2,1,true,30)", [`00000000-0000-4000-8000-${String(index+1).padStart(12,"0")}`,slot]);
    }
    await db.exec(`
      INSERT INTO game_items VALUES ('00000000-0000-4000-8000-000000000009','sword',1,true,35);
      INSERT INTO player_items VALUES ('${uid}','00000000-0000-4000-8000-000000000009',true,'${uid}',35,'green');
    `);
    const sql = readFileSync("src/test/fixtures/complete-existing-starter-equipment.sql","utf8");
    await db.exec(sql);
    await db.exec(sql);
    const {rows} = await db.query<{slot:string;item_id:string}>("SELECT g.slot,p.item_id FROM player_items p JOIN game_items g ON g.id=p.item_id WHERE p.user_id=$1 AND equipped",[uid]);
    expect(rows).toHaveLength(8);
    expect(rows.map(r=>r.slot).sort()).toEqual(slots.sort());
    expect(rows.find(r=>r.slot==="sword")?.item_id).toBe("00000000-0000-4000-8000-000000000009");
    const higher = await db.query<{count:number}>("SELECT count(*)::int AS count FROM player_items WHERE user_id='10000000-0000-4000-8000-000000000002'");
    expect(higher.rows[0]?.count).toBe(0);
  } finally { await db.close(); }
},30000);