import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

const db = new PGlite();
const player = "10000000-0000-4000-8000-000000000001";
const staff = "10000000-0000-4000-8000-000000000002";

beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
    CREATE TABLE profiles(id uuid PRIMARY KEY);
    CREATE TABLE chat_bans(user_id uuid PRIMARY KEY,until_at timestamptz,reason text,created_by uuid,created_at timestamptz DEFAULT now());
    CREATE TABLE chat_messages(user_id uuid,body text);
    CREATE TABLE clan_chat_messages(user_id uuid,body text);
    CREATE TABLE zombie_chat(user_id uuid,body text);
    CREATE TABLE player_mail(sender_id uuid,recipient_id uuid,body text);
    INSERT INTO profiles VALUES('${player}'),('${staff}');`);
  const base = readFileSync("drizzle/migrations/0056_communication_bans_history.sql", "utf8");
  await db.exec(base.slice(0, base.indexOf("CREATE OR REPLACE FUNCTION public.admin_communication_ban")));
  const disabled = readFileSync("drizzle/migrations/0232_disable_dragon_radar_and_automatic_chat_bans.sql", "utf8");
  await db.exec(disabled.slice(disabled.indexOf("-- [manual-moderation]")));
  await db.exec(readFileSync("drizzle/migrations/0233_ignore_automatic_ban_history_on_send.sql", "utf8"));
  await db.exec(`CREATE TRIGGER moderation BEFORE INSERT ON chat_messages FOR EACH ROW EXECUTE FUNCTION moderate_chat_insert();`);
}, 30000);
beforeEach(async () => {
  await db.exec(`TRUNCATE chat_messages,player_mail,chat_bans,communication_bans;
    SELECT set_config('test.uid','${player}',false);`);
});
afterAll(async () => db.close());

it("allows formerly filtered words without creating an automatic one-hour ban", async () => {
  await db.query("INSERT INTO chat_messages VALUES($1,'reklam https://example.com fuck')", [player]);
  expect((await db.query("SELECT * FROM chat_messages")).rows).toHaveLength(1);
  expect((await db.query("SELECT * FROM chat_bans")).rows).toHaveLength(0);
  expect((await db.query("SELECT * FROM communication_bans")).rows).toHaveLength(0);
});

it("ignores a previous automatic ban and its copied history without deleting either", async () => {
  await db.query("INSERT INTO chat_bans(user_id,until_at,reason) VALUES($1,now()+interval '1 hour','Reklam')", [player]);
  await db.query("INSERT INTO chat_messages VALUES($1,'Salam')", [player]);
  await db.query("INSERT INTO player_mail VALUES($1,$2,'Salam')", [player,staff]);
  expect((await db.query("SELECT * FROM chat_messages")).rows).toHaveLength(1);
  expect((await db.query("SELECT * FROM player_mail")).rows).toHaveLength(1);
  expect((await db.query("SELECT * FROM chat_bans")).rows).toHaveLength(1);
  expect((await db.query("SELECT * FROM communication_bans")).rows).toHaveLength(1);
});

it.each(["chat", "mail", "both"])("preserves a staff-issued %s ban", async scope => {
  await db.query(`INSERT INTO communication_bans(user_id,scope,duration_seconds,reason,created_by,until_at)
    VALUES($1,$2,3600,'Əl ilə ban',$3,now()+interval '1 hour')`, [player,scope,staff]);
  const chat = db.query("INSERT INTO chat_messages VALUES($1,'Salam')", [player]);
  if (scope === "chat" || scope === "both") await expect(chat).rejects.toThrow("Əl ilə ban");
  else await chat;
  const mail = db.query("INSERT INTO player_mail VALUES($1,$2,'Salam')", [player,staff]);
  if (scope === "mail" || scope === "both") await expect(mail).rejects.toThrow("Əl ilə ban");
  else await mail;
});

it("preserves legacy manual chat bans", async () => {
  await db.query("INSERT INTO chat_bans(user_id,until_at,reason,created_by) VALUES($1,now()+interval '1 hour','Əl ilə ban',$2)", [player,staff]);
  await expect(db.query("INSERT INTO chat_messages VALUES($1,'Salam')", [player])).rejects.toThrow("Əl ilə ban");
});

it("still rejects a forged chat sender", async () => {
  await expect(db.query("INSERT INTO chat_messages VALUES($1,'Salam')", [staff])).rejects.toThrow("İcazə yoxdur");
});