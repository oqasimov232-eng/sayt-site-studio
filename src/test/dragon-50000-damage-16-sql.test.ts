import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";

const db = new PGlite();

beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated;`);
  const original = readFileSync("drizzle/migrations/0225_bonus_health_equals_shop_health.sql", "utf8");
  const start = original.indexOf("CREATE OR REPLACE FUNCTION public.dragon_roll_50000_item_stats");
  const end = original.indexOf("CREATE OR REPLACE FUNCTION public.player_items_shop_bonus_health", start);
  await db.exec(original.slice(start, end));
  await db.exec(`CREATE FUNCTION public.dragon_action(text,uuid,text,integer,integer,text,uuid,integer)
    RETURNS jsonb LANGUAGE plpgsql AS $$ DECLARE it jsonb := '{}'; BEGIN
    RETURN public.dragon_roll_50000_item_stats(to_jsonb(it)); END $$;`);
  const file = readdirSync("drizzle/migrations").find(name => name.endsWith("dragon_50000_weapon_ring_12_16.sql"));
  if (!file) throw new Error("Missing Dragon migration");
  await db.exec(readFileSync(`drizzle/migrations/${file}`, "utf8"));
}, 30000);
afterAll(async () => db.close());

it.each(["sword", "ring"])("%s zərbəsi 12–16%% olur; can və müdafiə əvvəlki həddə qalır", async slot => {
  await db.exec("SELECT setseed(0.42)");
  const result = await db.query<Record<string, number>>(`SELECT
    min((s->>'damage_min')::int) lo, max((s->>'damage_min')::int) hi,
    min((s->>'damage_max')::int) maxlo, max((s->>'damage_max')::int) maxhi,
    min((s->>'hp')::int) hpmin, max((s->>'hp')::int) hpmax,
    min((s->>'defense')::int) defmin, max((s->>'defense')::int) defmax
    FROM (SELECT dragon_roll_50000_damage_16(jsonb_build_object('slot',$1::text,
      'damage_min',10000,'damage_max',20000,'hp',10000,'defense',10000)) s
      FROM generate_series(1,1000)) rolls`, [slot]);
  const row = result.rows[0]!;
  expect(row["lo"]).toBeGreaterThanOrEqual(11200);
  expect(row["hi"]).toBeLessThanOrEqual(11600);
  expect(row["hi"]).toBeGreaterThan(11580);
  expect(row["maxlo"]).toBeGreaterThanOrEqual(22400);
  expect(row["maxhi"]).toBeLessThanOrEqual(23200);
  expect(row["hpmin"]).toBeGreaterThanOrEqual(10500);
  expect(row["hpmax"]).toBeLessThanOrEqual(11200);
  expect(row["defmin"]).toBeGreaterThanOrEqual(10500);
  expect(row["defmax"]).toBeLessThanOrEqual(11200);
});

it("digər əşyalarda və ortaq Zombi hesablamasında heç nə dəyişmir", async () => {
  const item = { slot: "armor", damage_min: 100, damage_max: 200, hp: 100, defense: 100, crit: 100 };
  await db.exec("SELECT setseed(0.25)");
  const old = await db.query("SELECT dragon_roll_50000_item_stats($1::jsonb) s", [JSON.stringify(item)]);
  await db.exec("SELECT setseed(0.25)");
  const current = await db.query("SELECT dragon_roll_50000_damage_16($1::jsonb) s", [JSON.stringify(item)]);
  expect(current.rows).toEqual(old.rows);
});

it("Draqonun xüsusi mükafat yolu yeni hesablamaya keçir", async () => {
  const result = await db.query<{ def: string }>("SELECT pg_get_functiondef('dragon_action(text,uuid,text,integer,integer,text,uuid,integer)'::regprocedure) def");
  expect(result.rows[0]?.def).toContain("public.dragon_roll_50000_damage_16(to_jsonb(it))");
});