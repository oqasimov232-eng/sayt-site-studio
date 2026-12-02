import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const db = new PGlite();
const admin = "10000000-0000-4000-8000-000000000001";
const mod = "10000000-0000-4000-8000-000000000002";
const player = "10000000-0000-4000-8000-000000000003";
const modBan = "30000000-0000-4000-8000-000000000001";
const adminBan = "30000000-0000-4000-8000-000000000002";
const as = (id: string) => db.exec(`SET test.uid='${id}'`);

describe("Otaq Nəzarətçisinin ban açması və aylıq VIP qiyməti", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
      CREATE TYPE app_role AS ENUM('admin','user','room_moderator');
      CREATE TABLE profiles(id uuid PRIMARY KEY,login text,brilliant integer DEFAULT 0,vip_until timestamptz);
      CREATE TABLE user_roles(user_id uuid NOT NULL,role app_role NOT NULL);
      CREATE FUNCTION has_role(_user_id uuid,_role app_role) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS(SELECT 1 FROM user_roles WHERE user_id=_user_id AND role=_role) $$;
      CREATE FUNCTION is_chat_staff(_uid uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS(SELECT 1 FROM user_roles WHERE user_id=_uid AND role IN('admin','room_moderator')) $$;
      CREATE FUNCTION assert_game_access() RETURNS void LANGUAGE sql AS $$ SELECT $$;
      CREATE TABLE chat_bans(user_id uuid PRIMARY KEY,until_at timestamptz);
      CREATE TABLE system_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,body text);
      CREATE TABLE communication_bans(id uuid PRIMARY KEY,user_id uuid,scope text,created_by uuid,until_at timestamptz,revoked_at timestamptz);`);
    await db.exec(readFileSync("drizzle/migrations/0160_vip_price_and_moderator_unban.sql", "utf8"));
    await db.exec(`INSERT INTO profiles(id,login,brilliant) VALUES('${admin}','Admin',0),('${mod}','Nezaretci',0),('${player}','Oyuncu',1200);
      INSERT INTO user_roles VALUES('${admin}','admin'),('${mod}','room_moderator');
      INSERT INTO communication_bans VALUES('${modBan}','${player}','mail','${mod}',now()+interval '1 day',NULL),('${adminBan}','${player}','mail','${admin}',now()+interval '1 day',NULL);`);
  }, 30000);
  afterAll(async () => db.close());

  it("adi oyunçu ban aça bilmir", async () => {
    await as(player);
    await expect(db.exec(`SELECT admin_revoke_communication_ban('${modBan}')`)).rejects.toThrow("Yalnız idarə heyəti");
  });
  it("nəzarətçi öz verdiyi banı açır və açan qeyd olunur", async () => {
    await as(mod);
    await db.exec(`SELECT admin_revoke_communication_ban('${modBan}')`);
    const r = await db.query<{ revoked_by: string | null; open: boolean }>(`SELECT revoked_by, revoked_at IS NULL AS open FROM communication_bans WHERE id='${modBan}'`);
    expect(r.rows[0]).toEqual({ revoked_by: mod, open: false });
  });
  it("nəzarətçi administratorun banını aça bilmir, administrator açır", async () => {
    await as(mod);
    await expect(db.exec(`SELECT admin_revoke_communication_ban('${adminBan}')`)).rejects.toThrow("yalnız administrator");
    await as(admin);
    await db.exec(`SELECT admin_revoke_communication_ban('${adminBan}')`);
    const r = await db.query<{ revoked_by: string | null }>(`SELECT revoked_by FROM communication_bans WHERE id='${adminBan}'`);
    expect(r.rows[0]?.revoked_by).toBe(admin);
  });
  it("aylıq VIP 1200 Brilliant tutur", async () => {
    await as(player);
    await db.exec("SELECT buy_vip(30)");
    const r = await db.query<{ brilliant: number }>(`SELECT brilliant FROM profiles WHERE id='${player}'`);
    expect(r.rows[0]?.brilliant).toBe(0);
  });
});
