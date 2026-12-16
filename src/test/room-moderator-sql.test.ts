import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const db = new PGlite();
const admin = "10000000-0000-4000-8000-000000000001";
const mod = "10000000-0000-4000-8000-000000000002";
const player = "10000000-0000-4000-8000-000000000003";
const other = "10000000-0000-4000-8000-000000000004";
const protectedPlayer = "f03ff3ec-7257-4ca7-87f3-438c3c7b548c";
const message = "20000000-0000-4000-8000-000000000001";
const as = (id: string) => db.exec(`SET test.uid='${id}'`);

describe("Otaq Nəzarətçisi rütbəsi", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
      CREATE TYPE app_role AS ENUM('admin','user');
      CREATE TABLE profiles(id uuid PRIMARY KEY,login text UNIQUE,side text DEFAULT 'insan',level integer DEFAULT 5);
      CREATE TABLE user_roles(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,role app_role NOT NULL,UNIQUE(user_id,role));
      CREATE FUNCTION has_role(_user_id uuid,_role app_role) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS(SELECT 1 FROM user_roles WHERE user_id=_user_id AND role=_role) $$;
      CREATE TABLE chat_messages(id uuid PRIMARY KEY,user_id uuid,body text);
      CREATE TABLE clan_chat_messages(id uuid PRIMARY KEY,user_id uuid,body text);
      CREATE TABLE zombie_chat(id uuid PRIMARY KEY,user_id uuid,body text);
      CREATE TABLE chat_bans(user_id uuid PRIMARY KEY,until_at timestamptz,reason text,created_by uuid,created_at timestamptz DEFAULT now());
      CREATE TABLE forum_topics(id uuid PRIMARY KEY,approval_status text);
      CREATE TABLE communication_bans(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,scope text,duration_seconds integer,reason text,created_by uuid,until_at timestamptz,revoked_at timestamptz,created_at timestamptz DEFAULT now());
      CREATE TABLE system_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,body text);
      CREATE TABLE player_mail(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),sender_id uuid,recipient_id uuid,body text,created_at timestamptz DEFAULT now());
      CREATE TABLE mail_audit_log(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),admin_id uuid,target_id uuid,created_at timestamptz DEFAULT now());`);
    await db.exec(readFileSync("drizzle/migrations/0157_room_moderator_role.sql", "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0218_protect_die_happy_mail_from_moderator_review.sql", "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0229_die_happy_mail_staff_visibility.sql", "utf8"));
    await db.exec(`INSERT INTO profiles(id,login) VALUES('${admin}','Admin'),('${mod}','Nezaretci'),('${player}','Oyuncu'),('${other}','Diger');
      INSERT INTO user_roles(user_id,role) VALUES('${admin}','admin');
      INSERT INTO chat_messages VALUES('${message}','${player}','salam');
      INSERT INTO player_mail(sender_id,recipient_id,body) VALUES('${player}','${other}','dostuma'),('${player}','${admin}','adminə');`);
  }, 30000);
  afterAll(async () => db.close());

  it("rütbəni yalnız administrator ləqəb yazaraq verir və o, İdarə heyətində görünür", async () => {
    await as(player);
    await expect(db.exec("SELECT admin_set_room_moderator('Nezaretci',true)")).rejects.toThrow("Yalnız administrator");
    await as(admin);
    await expect(db.exec("SELECT admin_set_room_moderator('yoxdur',true)")).rejects.toThrow("Bu ləqəbdə oyunçu tapılmadı");
    await db.exec("SELECT admin_set_room_moderator(' nezaretci ',true)");
    const staff = await db.query<{ staff: { login: string; role: string }[] }>("SELECT staff_list() AS staff");
    expect(staff.rows[0]?.staff.map(s => [s.login, s.role])).toEqual([["Admin", "admin"], ["Nezaretci", "room_moderator"]]);
  });
  it("adi oyunçu mesaj silə, ban verə və məktub oxuya bilmir", async () => {
    await as(player);
    await expect(db.exec(`SELECT admin_moderation_action('delete','${message}','chat_messages')`)).rejects.toThrow("Yalnız administrator");
    await expect(db.exec(`SELECT admin_communication_ban('${other}','chat',3600,'səbəb')`)).rejects.toThrow("Yalnız idarə heyəti");
    await expect(db.exec(`SELECT admin_review_mail('${other}')`)).rejects.toThrow("Yalnız idarə heyəti");
  });
  it("nəzarətçi çat mesajını silir və 1 saat, 3 saat, 1 gün, 3 gün, 1 həftə ban verir", async () => {
    await as(mod);
    await db.exec(`SELECT admin_moderation_action('delete','${message}','chat_messages')`);
    expect((await db.query("SELECT 1 FROM chat_messages")).rows).toHaveLength(0);
    for (const [seconds, scope] of [[3600, "chat"], [10800, "mail"], [86400, "both"], [259200, "chat"], [604800, "mail"]] as const) await db.exec(`SELECT admin_communication_ban('${player}','${scope}',${seconds},'söyüş')`);
    const bans = await db.query<{ duration_seconds: number; created_by: string }>("SELECT duration_seconds,created_by FROM communication_bans ORDER BY duration_seconds");
    expect(bans.rows.map(b => b.duration_seconds)).toEqual([3600, 10800, 86400, 259200, 604800]);
    expect(bans.rows.every(b => b.created_by === mod)).toBe(true);
    const notice = await db.query<{ body: string }>("SELECT body FROM system_messages ORDER BY body LIMIT 1");
    expect(notice.rows[0]?.body).toContain("Otaq Nəzarətçisi sizə");
    await expect(db.exec(`SELECT admin_communication_ban('${player}','chat',7200,'söyüş')`)).rejects.toThrow("Müddət, bölmə və səbəb düzgün seçilməlidir");
  });
  it("nəzarətçi idarə heyətinə ban verə, forum təsdiqləyə bilmir", async () => {
    await as(mod);
    await expect(db.exec(`SELECT admin_communication_ban('${admin}','chat',3600,'səbəb')`)).rejects.toThrow("İdarə heyətinə ban vermək olmaz");
    await expect(db.exec(`SELECT admin_moderation_action('approve','${message}','chat_messages')`)).rejects.toThrow("Yalnız administrator");
    await expect(db.exec(`SELECT admin_moderation_action('ban','${player}','chat_messages')`)).rejects.toThrow("Yalnız administrator");
  });
  it("nəzarətçi oyunçunun kimlərlə yazışdığını görür, administratorla yazışma gizli qalır", async () => {
    await as(mod);
    const seen = await db.query<{ mail: { sender: string; recipient: string }[] }>(`SELECT admin_review_mail('${player}') AS mail`);
    expect(seen.rows[0]?.mail.map(m => [m.sender, m.recipient])).toEqual([["Oyuncu", "Diger"]]);
    await expect(db.exec(`SELECT admin_review_mail('${admin}')`)).rejects.toThrow("Administratorun yazışması açılmır");
    expect((await db.query(`SELECT 1 FROM mail_audit_log WHERE admin_id='${mod}'`)).rows).toHaveLength(1);
    await as(admin);
    const all = await db.query<{ mail: unknown[] }>(`SELECT admin_review_mail('${player}') AS mail`);
    expect(all.rows[0]?.mail).toHaveLength(2);
  });
  it("Die_HappY yazışması nəzarətçiyə hər iki tərəfdən görünür və yoxlama qeydə alınır", async () => {
    await db.exec(`INSERT INTO profiles(id,login) VALUES('${protectedPlayer}','Die_HappY');
      INSERT INTO player_mail(sender_id,recipient_id,body) VALUES('${protectedPlayer}','${other}','gizli göndəriş'),('${other}','${protectedPlayer}','gizli cavab');`);
    await as(mod);
    const direct = await db.query<{ mail: { body: string }[] }>(`SELECT admin_review_mail('${protectedPlayer}') AS mail`);
    expect(direct.rows[0]?.mail.map(m => m.body).sort()).toEqual(["gizli cavab", "gizli göndəriş"]);
    expect((await db.query(`SELECT 1 FROM mail_audit_log WHERE admin_id='${mod}' AND target_id='${protectedPlayer}'`)).rows).toHaveLength(1);
    const seen = await db.query<{ mail: { sender_id: string; recipient_id: string }[] }>(`SELECT admin_review_mail('${other}') AS mail`);
    expect(seen.rows[0]?.mail).toHaveLength(3);
    expect(seen.rows[0]?.mail.filter(m => m.sender_id === protectedPlayer || m.recipient_id === protectedPlayer)).toHaveLength(2);
    await db.exec(`UPDATE profiles SET login='YeniLeqeb' WHERE id='${protectedPlayer}'`);
    const renamed = await db.query<{ mail: unknown[] }>(`SELECT admin_review_mail('${protectedPlayer}') AS mail`);
    expect(renamed.rows[0]?.mail).toHaveLength(2);
    await as(admin);
    const all = await db.query<{ mail: unknown[] }>(`SELECT admin_review_mail('${protectedPlayer}') AS mail`);
    expect(all.rows[0]?.mail).toHaveLength(2);
  });
  it("rütbə geri alınanda səlahiyyət dərhal itir", async () => {
    await as(admin);
    await db.exec("SELECT admin_set_room_moderator('Nezaretci',false)");
    await as(mod);
    await expect(db.exec(`SELECT admin_communication_ban('${player}','chat',3600,'səbəb')`)).rejects.toThrow("Yalnız idarə heyəti");
    await expect(db.exec(`SELECT admin_review_mail('${player}')`)).rejects.toThrow("Yalnız idarə heyəti");
  });
});
