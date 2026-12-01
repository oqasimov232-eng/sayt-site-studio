import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";

const db = new PGlite();
const player = "10000000-0000-4000-8000-000000000001";
const other = "10000000-0000-4000-8000-000000000002";
const asUser = (uid: string, iat: number) => db.exec(`SELECT set_config('app.uid','${uid}',false), set_config('app.iat','${iat}',false);`);
const access = () => db.query("SELECT public.assert_game_access()");
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('iat',current_setting('app.iat',true)::bigint) $$;
    CREATE TABLE auth.sessions(id serial PRIMARY KEY,user_id uuid);
    CREATE FUNCTION public.game_account_blocked(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
    INSERT INTO auth.sessions(user_id) VALUES('${player}'),('${player}'),('${other}');`);
  await db.exec(readFileSync("drizzle/migrations/0158_password_change_revokes_sessions.sql", "utf8"));
}, 30000);
afterAll(async () => db.close());

it("closes every old sign-in of the player whose password the admin changed", async () => {
  const before = Math.floor(Date.now() / 1000) - 600;
  await asUser(player, before);
  await access();
  await db.query("SELECT public.admin_revoke_sessions($1)", [player]);
  expect((await db.query<{ user_id: string }>("SELECT user_id FROM auth.sessions")).rows.map(r => r.user_id)).toEqual([other]);
  await expect(access()).rejects.toThrow("Parol dəyişdirilib");
});
it("lets the player back in with a sign-in made after the change and leaves others alone", async () => {
  await asUser(player, Math.floor(Date.now() / 1000) + 5);
  await access();
  await asUser(other, Math.floor(Date.now() / 1000) - 600);
  await access();
});
