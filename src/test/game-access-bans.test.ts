import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";

const db = new PGlite();
const admin = "10000000-0000-4000-8000-000000000001";
const player = "10000000-0000-4000-8000-000000000002";
const other = "10000000-0000-4000-8000-000000000003";
const device = "20000000-0000-4000-8000-000000000001";
const chats = ["chat_messages", "clan_chat_messages", "dragon_chat", "zombie_chat", "pvp_chat_messages"];
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
    CREATE TABLE user_roles(user_id uuid,role text);
    CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS(SELECT 1 FROM user_roles WHERE user_id=$1 AND role=$2) $$;
    CREATE TABLE profiles(id uuid PRIMARY KEY,login text,level integer,auth_alias text);
    ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
    GRANT SELECT ON profiles TO authenticated;
    CREATE POLICY profiles_read ON profiles FOR SELECT TO authenticated USING(true);
    INSERT INTO profiles VALUES('${admin}','Admin',1,'Admin'),('${player}','Player',2,'Player'),('${other}','Other',3,'Other');
    INSERT INTO user_roles VALUES('${admin}','admin');
    CREATE TABLE player_mail(id uuid DEFAULT gen_random_uuid(),sender_id uuid,recipient_id uuid,body text);
    CREATE TABLE forum_topics(user_id uuid); CREATE TABLE forum_replies(user_id uuid);
    CREATE FUNCTION test_game_action() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN PERFORM auth.uid(); RETURN 1; END $$;
    ${chats.map(table => `CREATE TABLE ${table}(id uuid DEFAULT gen_random_uuid(),user_id uuid,body text);`).join("\n")}`);
  for (const file of ["0077_player_access_admin.sql", "0078_restrict_access_record_grants.sql", "0097_admin_game_access_bans.sql", "0098_level_two_messaging.sql", "0099_admin_release_banned_nickname.sql"]) {
    await db.exec(readFileSync(`drizzle/migrations/${file}`, "utf8"));
  }
  const levelThree = readFileSync("drizzle/migrations/0155_chat_level_three_dragon_box_potions.sql", "utf8");
  await db.exec(levelThree.slice(levelThree.indexOf("CREATE OR REPLACE FUNCTION"), levelThree.indexOf("DO $dragon$")));
  await db.exec(`SELECT record_player_access('${player}','192.0.2.1','${device}','Android','test');
    SELECT record_player_access('${other}','192.0.2.1','${device}','Android','test');`);
}, 30000);
afterAll(() => db.close());

it("requires level 3 in every chat, while allowing level 3 and administrator messages", async () => {
  for (const table of chats) {
    await expect(db.exec(`INSERT INTO ${table}(user_id,body) VALUES('${player}','hello')`)).rejects.toThrow("ən azı 3-cü səviyyə");
    await db.exec(`INSERT INTO ${table}(user_id,body) VALUES('${other}','hello'),('${admin}','hello')`);
    expect((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`)).rows[0]?.n).toBe(2);
  }
});
it("allows below-level-three private messages only to administrators", async () => {
  await expect(db.exec(`INSERT INTO player_mail(sender_id,recipient_id,body) VALUES('${player}','${other}','hello')`)).rejects.toThrow("ən azı 3-cü səviyyə");
  await db.exec(`INSERT INTO player_mail(sender_id,recipient_id,body) VALUES('${player}','${admin}','hello'),('${other}','${player}','hello')`);
  expect((await db.query<{ n: number }>("SELECT count(*)::int AS n FROM player_mail")).rows[0]?.n).toBe(2);
});
it("denies non-admin bans and bans targeting administrators", async () => {
  await db.exec(`SET test.uid='${player}'`);
  await expect(db.exec(`SELECT admin_game_ban('${other}',true,true,'Reklam')`)).rejects.toThrow("Yalnız administrator");
  await db.exec(`SET test.uid='${admin}'`);
  await expect(db.exec(`SELECT admin_game_ban('${admin}',true,true,'Reklam')`)).rejects.toThrow("Administrator qadağan edilə bilməz");
});
it("blocks a selected nickname and chosen IP/browser, but keeps unrelated IPs accessible", async () => {
  await db.exec(`SET test.uid='${admin}'; SELECT admin_game_ban('${player}',true,true,'Reklam')`);
  const result = await db.query<{ target: boolean; matched: boolean; unrelated: boolean; protected_admin: boolean }>(`SELECT game_account_blocked('${player}') AS target, game_entry_blocked('192.0.2.1',NULL) AS matched, game_entry_blocked('192.0.2.2',NULL) AS unrelated, game_account_blocked('${admin}') AS protected_admin`);
  expect(result.rows[0]).toEqual({ target: true, matched: true, unrelated: false, protected_admin: false });
  expect((await db.query<{ blocked: boolean }>(`SELECT game_entry_blocked(NULL,'${device}') AS blocked`)).rows[0]?.blocked).toBe(true);
});
it("denies banned accounts direct game actions and profile reads", async () => {
  await db.exec(`SET test.uid='${player}'`);
  await expect(db.exec("SELECT test_game_action()")).rejects.toThrow("Oyuna girişiniz qadağan edilib");
  await db.exec("SET ROLE authenticated");
  expect((await db.query("SELECT * FROM profiles")).rows).toEqual([]);
  await db.exec("RESET ROLE");
});
it("revocation restores access and preserves the administrator's audit record", async () => {
  await db.exec(`SET test.uid='${admin}'; SELECT admin_game_unban('${player}'); SET test.uid='${player}'`);
  expect((await db.query<{ blocked: boolean }>(`SELECT game_account_blocked('${player}') AS blocked`)).rows[0]?.blocked).toBe(false);
  expect((await db.query<{ action: number }>("SELECT test_game_action() AS action")).rows[0]?.action).toBe(1);
  expect((await db.query<{ n: number }>("SELECT count(*)::int AS n FROM game_access_bans WHERE revoked_at IS NOT NULL")).rows[0]?.n).toBe(1);
});
it("does not match other accounts when IP and browser banning are unselected", async () => {
  await db.exec(`SET test.uid='${admin}'; SELECT admin_game_ban('${player}',false,false,'Reklam')`);
  expect((await db.query<{ blocked: boolean }>(`SELECT game_account_blocked('${other}') AS blocked`)).rows[0]?.blocked).toBe(false);
  await db.exec(`SELECT admin_game_unban('${player}')`);
});
it("prevents anonymous and ordinary players from changing the ban list or calling the privileged entry check", async () => {
  await db.exec(`SET test.uid='${other}'; SET ROLE authenticated`);
  expect((await db.query("SELECT * FROM game_access_bans")).rows).toEqual([]);
  await expect(db.exec(`INSERT INTO game_access_bans(user_id,reason,created_by) VALUES('${player}','fake','${other}')`)).rejects.toThrow("permission denied");
  await expect(db.exec("SELECT game_entry_blocked(NULL,NULL)")).rejects.toThrow("permission denied");
  await db.exec("RESET ROLE");
});
it("frees a nickname only for banned non-administrators and only with the generated deleted name", async () => {
  await db.exec(`SET test.uid='${admin}'`);
  await expect(db.exec(`SELECT admin_release_nickname('${player}','Silinib_abc123')`)).rejects.toThrow("Əvvəlcə oyun qadağası");
  await db.exec(`SELECT admin_game_ban('${player}',true,true,'Reklam')`);
  await expect(db.exec(`SELECT admin_release_nickname('${player}','Admin')`)).rejects.toThrow("Yanlış ad");
  await expect(db.exec(`SELECT admin_release_nickname('${admin}','Silinib_abc123')`)).rejects.toThrow("Administrator qadağan edilə bilməz");
  await db.exec(`SELECT admin_release_nickname('${player}','Silinib_abc123')`);
  expect((await db.query("SELECT login,auth_alias FROM profiles WHERE id=$1", [player])).rows).toEqual([{ login: "Silinib_abc123", auth_alias: "Silinib_abc123" }]);
  expect((await db.query<{ blocked: boolean }>(`SELECT game_account_blocked('${player}') AS blocked`)).rows[0]?.blocked).toBe(true);
  expect((await db.query<{ blocked: boolean }>(`SELECT game_entry_blocked('192.0.2.1','${device}') AS blocked`)).rows[0]?.blocked).toBe(true);
});
