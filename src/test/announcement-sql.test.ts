import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const db = new PGlite();
const uid = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const as = (n: number) => db.exec(`SELECT set_config('test.uid','${uid(n)}',false)`);
const current = async () => (await db.query<{ a: { id: string; body: string } | null }>("SELECT announcement_current() a")).rows[0]?.a ?? null;

describe("admin announcement protected rules", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
      CREATE TYPE app_role AS ENUM('admin','user','room_moderator');
      CREATE TABLE profiles(id uuid PRIMARY KEY);
      CREATE FUNCTION has_role(_u uuid,_r app_role) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT _r='admin' AND _u='${uid(1)}'::uuid $$;
      INSERT INTO profiles VALUES('${uid(1)}'),('${uid(2)}'),('${uid(3)}');`);
    await db.exec(readFileSync("drizzle/migrations/0187_admin_announcements.sql", "utf8").replaceAll("--> statement-breakpoint", ""));
  }, 30000);
  afterAll(async () => { await db.close(); });

  it("lets only an admin publish", async () => {
    await as(2);
    await expect(db.query("SELECT admin_announcement_set('hack')")).rejects.toThrow(/Yalnız admin/);
    expect(await current()).toBeNull();
  });
  it("shows the text to everyone and hides it for good only for the reader", async () => {
    await as(1); await db.query("SELECT admin_announcement_set('  Yenilik  ')");
    await as(2); const seen = await current(); expect(seen?.body).toBe("Yenilik");
    await db.query("SELECT announcement_mark_read($1)", [seen!.id]);
    await db.query("SELECT announcement_mark_read($1)", [seen!.id]);
    expect(await current()).toBeNull();
    await as(3); expect((await current())?.body).toBe("Yenilik");
  });
  it("shows a new announcement again and replaces the old one", async () => {
    await as(1); await db.query("SELECT admin_announcement_set('İkinci')");
    await as(2); expect((await current())?.body).toBe("İkinci");
    await as(3); expect((await current())?.body).toBe("İkinci");
  });
  it("removes the announcement when the admin clears it", async () => {
    await as(1); await db.query("SELECT admin_announcement_set('')");
    await as(3); expect(await current()).toBeNull();
  });
});
