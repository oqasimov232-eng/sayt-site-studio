import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";

const db = new PGlite();
const player = "10000000-0000-4000-8000-000000000001";
const other = "10000000-0000-4000-8000-000000000002";
const medal = "20000000-0000-4000-8000-000000000001";
const validImage = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

describe("Medal system rules in PostgreSQL", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS 'SELECT NULL::uuid';
      CREATE TABLE public.profiles(id uuid PRIMARY KEY);
      CREATE FUNCTION public.has_role(uuid, text) RETURNS boolean LANGUAGE sql AS 'SELECT true';`);
    const migration = readdirSync("drizzle/migrations").find(f => f.endsWith("_medals_system.sql"));
    if (!migration) throw new Error("Medals migration is missing");
    await db.exec(readFileSync(`drizzle/migrations/${migration}`, "utf8"));
  }, 30000);
  afterAll(async () => db.close());
  beforeEach(async () => {
    await db.exec(`TRUNCATE public.profiles, public.game_medals, public.player_medals;
      INSERT INTO public.profiles VALUES('${player}'),('${other}');
      INSERT INTO public.game_medals(id,name,reason,image_url) VALUES('${medal}','Premium','2.000.000-dən çox təcrübə yığdığına görə','${validImage}');`);
  });
  it("awards a medal to a player once", async () => {
    await db.query("INSERT INTO public.player_medals(user_id,medal_id) VALUES($1,$2)", [player, medal]);
    const { rows } = await db.query("SELECT * FROM public.player_medals");
    expect(rows).toHaveLength(1);
  });
  it("rejects giving the same medal to the same player twice", async () => {
    await db.query("INSERT INTO public.player_medals(user_id,medal_id) VALUES($1,$2)", [player, medal]);
    await expect(db.query("INSERT INTO public.player_medals(user_id,medal_id) VALUES($1,$2)", [player, medal])).rejects.toThrow();
    expect((await db.query("SELECT * FROM public.player_medals")).rows).toHaveLength(1);
  });
  it("allows the same medal for different players", async () => {
    await db.query("INSERT INTO public.player_medals(user_id,medal_id) VALUES($1,$2)", [player, medal]);
    await db.query("INSERT INTO public.player_medals(user_id,medal_id) VALUES($1,$2)", [other, medal]);
    expect((await db.query("SELECT * FROM public.player_medals")).rows).toHaveLength(2);
  });
  it("rejects a medal image that is not a raster data URL", async () => {
    await expect(db.query("INSERT INTO public.game_medals(name,reason,image_url) VALUES('X','Y','https://evil.example/x.svg')")).rejects.toThrow();
  });
  it("removes awarded medals when the medal is deleted", async () => {
    await db.query("INSERT INTO public.player_medals(user_id,medal_id) VALUES($1,$2)", [player, medal]);
    await db.query("DELETE FROM public.game_medals WHERE id=$1", [medal]);
    expect((await db.query("SELECT * FROM public.player_medals")).rows).toHaveLength(0);
  });
});
