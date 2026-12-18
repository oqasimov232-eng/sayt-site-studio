import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { beforeAll, afterAll, describe, expect, it } from "vitest";

const db = new PGlite();
const bot = "10000000-0000-4000-8000-000000000001";
const human = "10000000-0000-4000-8000-000000000002";
const as = (id: string) => db.query("SELECT set_config('test.uid',$1,false)", [id]);
// Replays a series of gaps (ms) as the caller's own actions without waiting in real time.
async function play(id: string, kind: string, gaps: number[]) {
  await as(id);
  await db.query("SELECT bot_tick($1,$2)", [id, kind]);
  for (const gap of gaps) {
    await db.query("UPDATE bot_activity SET last_at=clock_timestamp()-($3::numeric*interval '1 millisecond') WHERE user_id=$1 AND kind=$2", [id, kind, gap]);
    await db.query("SELECT bot_tick($1,$2)", [id, kind]);
  }
}
const due = async (id: string) => (await db.query<{ due: boolean }>("SELECT mob_confirmation_due AS due FROM profiles WHERE id=$1", [id])).rows[0]?.due;
const notes = async (id: string) => (await db.query<{ note: string }>("SELECT note FROM bot_suspicions WHERE user_id=$1 ORDER BY created_at", [id])).rows.map(r => r.note);

describe("bot guard", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
      CREATE FUNCTION has_role(_u uuid, _r text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY);
      INSERT INTO profiles VALUES('${bot}'),('${human}');
      CREATE TABLE mob_battles(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, status text DEFAULT 'active', round int DEFAULT 1, player_hp int DEFAULT 50, mob_hp int DEFAULT 50);
      CREATE TABLE dragon_members(user_id uuid, hp int DEFAULT 2000, version int DEFAULT 0, joined_at timestamptz DEFAULT now());
      CREATE TABLE pvp_members(user_id uuid, attack int);
      INSERT INTO dragon_members(user_id) VALUES('${bot}'),('${human}');`);
    await db.exec(readFileSync("drizzle/migrations/0147_mob_confirmation_every_50_wins.sql", "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0208_bot_guard.sql", "utf8"));
    const radar = readFileSync("drizzle/migrations/0214_dragon_radar_no_stone_and_25_rhythm.sql", "utf8");
    await db.exec(radar.slice(0, radar.indexOf("-- [dragon-radar]")));
    await db.exec(readFileSync(readdirSync("drizzle/migrations").map(f => "drizzle/migrations/" + f).find(f => f.includes("script_click_instant_check"))!, "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0216_mob_check_always_fifty.sql", "utf8"));
    const disabled = readFileSync("drizzle/migrations/0232_disable_dragon_radar_and_automatic_chat_bans.sql", "utf8");
    await db.exec(disabled.slice(0, disabled.indexOf("-- [dragon-radar]")));
  }, 30000);
  afterAll(async () => { await db.close(); });

  it("leaves a fast but uneven human alone", async () => {
    const gaps = Array.from({ length: 90 }, (_, i) => 420 + ((i * 53) % 170));
    await play(human, "mob", gaps);
    expect(await due(human)).toBe(false);
    expect(await notes(human)).toEqual([]);
  });

  it("asks a metronome for the digit check, even with pauses between fights", async () => {
    const gaps = Array.from({ length: 25 }, (_, i) => (i % 8 === 7 ? 2600 : 500 + (i % 3) * 8));
    await play(bot, "mob", gaps);
    expect(await due(bot)).toBe(true);
    expect((await notes(bot))[0]).toContain("Mob döyüşü: 25 ardıcıl hərəkət eyni ritmlə");
  });

  it("blocks dragon shots while the check is pending and never sends the digit as text", async () => {
    await as(bot);
    await expect(db.query("UPDATE dragon_members SET version=version+1 WHERE user_id=$1", [bot])).rejects.toThrow("rəqəm təsdiqini");
    const c = (await db.query<{ c: Record<string, unknown> }>("SELECT read_mob_confirmation() AS c")).rows[0]?.c;
    expect(c?.["target"]).toBeUndefined();
    expect(String(c?.["image"])).toContain("<svg");
    expect(c?.["choices"]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("locks for ten minutes after three wrong answers and frees every battle after the right one", async () => {
    await as(bot);
    for (let i = 0; i < 3; i++) {
      await db.query("UPDATE mob_confirmation_state SET retry_at=NULL WHERE user_id=$1", [bot]);
      const s = (await db.query<{ id: string; target: number }>("SELECT challenge_id AS id, target FROM mob_confirmation_state WHERE user_id=$1", [bot])).rows[0];
      await db.query("SELECT answer_mob_confirmation($1,$2)", [s?.id, ((s?.target ?? 1) % 9) + 1]);
    }
    const locked = (await db.query<{ c: { retry_seconds: number } }>("SELECT read_mob_confirmation() AS c")).rows[0]?.c;
    expect(locked?.retry_seconds).toBeGreaterThan(590);
    expect(await notes(bot)).toContain("Rəqəm təsdiqi: ardıcıl 3 səhv cavab, 10 dəqiqə gözləmə");
    await db.query("UPDATE mob_confirmation_state SET retry_at=NULL WHERE user_id=$1", [bot]);
    const s = (await db.query<{ id: string; target: number }>("SELECT challenge_id AS id, target FROM mob_confirmation_state WHERE user_id=$1", [bot])).rows[0];
    await db.query("SELECT answer_mob_confirmation($1,$2)", [s?.id, s?.target]);
    expect(await due(bot)).toBe(false);
    await db.query("UPDATE dragon_members SET version=version+1 WHERE user_id=$1", [bot]);
  });

  it("does not flag rapid manual Dragon shots or the 200-shot milestone", async () => {
    await as(human);
    await db.query("UPDATE dragon_members SET version=199, joined_at=now()-interval '160 seconds' WHERE user_id=$1", [human]);
    await db.query("UPDATE dragon_members SET version=200 WHERE user_id=$1", [human]);
    await play(human, "dragon", Array.from({ length: 30 }, () => 500));
    expect(await notes(human)).toEqual([]);
    expect(await due(human)).toBe(false);
  });

  it("ignores rows changed by another player and keeps suspicions unreadable to players", async () => {
    await as(human);
    await db.query("UPDATE pvp_members SET attack=1 WHERE user_id=$1", [bot]);
    expect((await db.query("SELECT 1 FROM bot_activity WHERE user_id=$1 AND kind='pvp'", [bot])).rows).toHaveLength(0);
    expect((await db.query<{ ok: boolean }>("SELECT has_table_privilege('authenticated','bot_suspicions','INSERT') AS ok")).rows[0]?.ok).toBe(false);
    expect((await db.query<{ ok: boolean }>("SELECT has_function_privilege('authenticated','bot_tick(uuid,text)','EXECUTE') AS ok")).rows[0]?.ok).toBe(false);
  });

  it("raises the digit check on a scripted click at once without clearing a running lockout", async () => {
    await as(human);
    await db.query("SELECT report_script_click()");
    await db.query("SELECT report_script_click()");
    expect(await due(human)).toBe(true);
    expect((await notes(human)).filter(n => n.startsWith("Skript kliki"))).toHaveLength(1);
    await expect(db.query("UPDATE dragon_members SET version=version+1 WHERE user_id=$1", [human])).rejects.toThrow("rəqəm təsdiqini");
    await db.query("UPDATE mob_confirmation_state SET retry_at=clock_timestamp()+interval '10 minutes', fails=2 WHERE user_id=$1", [human]);
    await db.query("SELECT report_script_click()");
    const s = (await db.query<{ fails: number; locked: boolean }>("SELECT fails, retry_at>clock_timestamp() AS locked FROM mob_confirmation_state WHERE user_id=$1", [human])).rows[0];
    expect(s).toEqual({ fails: 2, locked: true });
  });

  it("restarts the full 50 wins after a correct answer even for a flagged account", async () => {
    const wins = async (id: string) => (await db.query<{ wins: number }>("SELECT wins FROM mob_confirmation_state WHERE user_id=$1", [id])).rows[0]?.wins;
    const solve = async (id: string) => {
      await as(id);
      await db.query("UPDATE mob_confirmation_state SET retry_at=NULL WHERE user_id=$1", [id]);
      const s = (await db.query<{ id: string; target: number }>("SELECT challenge_id AS id, target FROM mob_confirmation_state WHERE user_id=$1", [id])).rows[0];
      await db.query("SELECT answer_mob_confirmation($1,$2)", [s?.id, s?.target]);
    };
    expect((await notes(human)).some(n => n.startsWith("Skript kliki"))).toBe(true);
    await solve(human);
    expect(await wins(human)).toBe(0);
    expect(await due(human)).toBe(false);
  });
});
