import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const db = new PGlite();
const sword = "20000000-0000-4000-8000-000000000001";
const armor = "20000000-0000-4000-8000-000000000002";
const bone = "9fb1941f-d295-4740-9fba-7a2da9677c14";

beforeAll(async () => {
  await db.exec(`
    CREATE TABLE game_items(id uuid PRIMARY KEY,slot text,damage_min int,damage_max int,hp int,defense int,crit int,anti_crit int,dodge int,anti_dodge int);
    CREATE TABLE player_items(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),item_id uuid,rarity text,stats jsonb,item_no int,enhancement_steps jsonb DEFAULT '[]',created_at timestamptz DEFAULT '2026-12-15 00:00+00');
    INSERT INTO game_items VALUES('${sword}','sword',900,1000,0,100,0,0,0,0),('${armor}','armor',0,0,1000,1000,0,0,0,0),('${bone}','sword',1562,1645,0,0,0,0,0,0);
    INSERT INTO player_items(item_id,rarity,stats,item_no,enhancement_steps,created_at) VALUES
      ('${bone}','green','{"damage_min":1562,"damage_max":1839}',1,'[2,2,2]','2026-12-15 00:00+00'),
      ('${bone}','green','{"damage_min":1562,"damage_max":1806}',2,'[]','2026-12-15 00:00+00'),
      ('${bone}','green','{"damage_min":1562,"damage_max":1809}',3,'[]','2026-12-21 17:40+00'),
      ('${bone}','blue','{"damage_min":1562,"damage_max":1672}',4,'[]','2026-12-15 00:00+00'),
      ('${sword}','blue','{"damage_min":900,"damage_max":1050,"defense":105}',5,'[]','2026-12-15 00:00+00'),
      ('${sword}','green','{"damage_min":900,"damage_max":1000}',6,'[]','2026-12-15 00:00+00'),
      ('${sword}','green','{"damage_min":900,"damage_max":1120}',7,'[]','2026-12-15 00:00+00'),
      ('${armor}','green','{"hp":1100,"defense":1050}',8,'[]','2026-12-15 00:00+00');`);
  const file = readdirSync("drizzle/migrations").find(name => name.endsWith("weapon_ring_damage_16.sql"));
  await db.exec(readFileSync(`drizzle/migrations/${file}`, "utf8"));
}, 30000);
afterAll(async () => db.close());

async function owned(no: number) {
  return (await db.query<{ stats: Record<string, number>; steps: number[] }>("SELECT stats,enhancement_steps steps FROM player_items WHERE item_no=$1", [no])).rows[0];
}

describe("silah və üzük zərbəsinin 16% şkalası", () => {
  it("köhnə 1672 bazasından tam 10% düşən qılıncı yeni 1645 bazasının 16%-inə keçirir və pillələri saxlayır", async () => {
    const row = await owned(1);
    expect(row?.stats["damage_max"]).toBe(1908);
    expect(row?.steps).toEqual([2, 2, 2]);
  });
  it("10-un 8-i ilə düşən qılıncı 16-nın 12.8-i ilə hesablayır", async () => {
    expect((await owned(2))?.stats["damage_max"]).toBe(1856);
  });
  it("yeni bazadan düşən qılıncda keyfiyyəti 1645-ə görə ölçür", async () => {
    expect((await owned(3))?.stats["damage_max"]).toBe(1907);
  });
  it("heç bir əşyanın zərbəsini azaltmır", async () => {
    expect((await owned(4))?.stats["damage_max"]).toBe(1672);
  });
  it("Göy 5%-i 8%-ə, Yaşılı minimum 8%-ə qaldırır, xüsusi artıqlığı saxlayır", async () => {
    expect((await owned(5))?.stats).toEqual({ damage_min: 900, damage_max: 1080, defense: 105 });
    expect((await owned(6))?.stats).toEqual({ damage_min: 972, damage_max: 1080 });
    expect((await owned(7))?.stats["damage_max"]).toBe(1180);
  });
  it("silah və üzük olmayan əşyalara toxunmur", async () => {
    expect((await owned(8))?.stats).toEqual({ hp: 1100, defense: 1050 });
  });
  it("yeni düşmədə Göy 0–8%, Yaşıl 8–16% zərbə verir, digər göstəricilər köhnə həddə qalır", async () => {
    const r = await db.query<Record<string, number>>(`SELECT
      min((b.s->>'damage_max')::int) bmin, max((b.s->>'damage_max')::int) bmax,
      min((g.s->>'damage_max')::int) gmin, max((g.s->>'damage_max')::int) gmax,
      max((g.s->>'defense')::int) gdef, max((a.s->>'hp')::int) ahp
      FROM generate_series(1,3000) n
      CROSS JOIN LATERAL (SELECT roll_item_stats(i,'blue') s FROM game_items i WHERE i.id='${sword}' AND n>0) b
      CROSS JOIN LATERAL (SELECT roll_item_stats(i,'green') s FROM game_items i WHERE i.id='${sword}' AND n>0) g
      CROSS JOIN LATERAL (SELECT roll_item_stats(i,'green') s FROM game_items i WHERE i.id='${armor}' AND n>0) a`);
    const v = r.rows[0]!;
    expect(v["bmin"]).toBe(1000); expect(v["bmax"]).toBeLessThanOrEqual(1080); expect(v["bmax"]).toBeGreaterThan(1050);
    expect(v["gmin"]).toBe(1080); expect(v["gmax"]).toBeLessThanOrEqual(1160); expect(v["gmax"]).toBeGreaterThan(1100);
    expect(v["gdef"]).toBeLessThanOrEqual(110); expect(v["ahp"]).toBeLessThanOrEqual(1100);
  });
});
