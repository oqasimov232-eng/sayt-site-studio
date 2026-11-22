import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";

const db = new PGlite();
beforeAll(async () => {
  await db.exec(`CREATE ROLE authenticated; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT $1 = '10000000-0000-4000-8000-000000000001'::uuid AND $2 = 'admin' $$;
    CREATE TABLE pvp_battles(id int PRIMARY KEY,is_group boolean);
    CREATE TABLE pvp_chat_messages(id int,battle_id int,body text);
    ALTER TABLE pvp_battles ENABLE ROW LEVEL SECURITY;
    ALTER TABLE pvp_chat_messages ENABLE ROW LEVEL SECURITY;
    INSERT INTO pvp_battles VALUES(1,true),(2,false);
    INSERT INTO pvp_chat_messages VALUES(1,1,'group message'),(2,2,'attack message');`);
  await db.exec(readFileSync("drizzle/migrations/0112_admin_battle_messages_read.sql", "utf8"));
}, 30000);
afterAll(async () => db.close());

it("allows administrators to read both group and attack messages outside their own battles", async () => {
  await db.exec(`SET ROLE authenticated; SELECT set_config('app.uid','10000000-0000-4000-8000-000000000001',false);`);
  const result = await db.query("SELECT m.body,b.is_group FROM pvp_chat_messages m JOIN pvp_battles b ON b.id=m.battle_id ORDER BY m.id");
  expect(result.rows).toEqual([{ body: "group message", is_group: true }, { body: "attack message", is_group: false }]);
  await db.exec("RESET ROLE");
});
it("does not expose other players' battle messages to a non-administrator", async () => {
  await db.exec(`SET ROLE authenticated; SELECT set_config('app.uid','10000000-0000-4000-8000-000000000002',false);`);
  expect((await db.query("SELECT * FROM pvp_chat_messages")).rows).toHaveLength(0);
  expect((await db.query("SELECT * FROM pvp_battles")).rows).toHaveLength(0);
  await db.exec("RESET ROLE");
});