import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const db = new PGlite();
let playerCondition = '';
let mobCondition = '';
let pvpCondition = '';
function condition(body: string, index: number) {
  const value = [...body.matchAll(/ELSIF (.+?) AND random\(\)\s*<\s*0\.5 THEN/g)][index]?.[1];
  if (!value) throw new Error('Missing live battle dodge expression');
  return value;
}
beforeAll(async () => {
  // Compile the real function definitions without invoking reward/account mutations.
  await db.exec(`SET check_function_bodies=false;
    CREATE TABLE mob_battles(id uuid); CREATE TABLE game_mobs(id uuid);
    CREATE TABLE game_items(id uuid); CREATE TABLE pvp_battles(id uuid);
    CREATE TABLE pvp_members(id uuid);`);
  await db.exec(readFileSync('src/test/fixtures/pre-dodge-correction.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0154_correct_attacker_accuracy_defender_dodge.sql', 'utf8'));
  const result = await db.query<{ proname: string; prosrc: string }>(
    "SELECT proname,prosrc FROM pg_proc WHERE proname IN ('mob_battle_hit','pvp_resolve')",
  );
  const mob = result.rows.find(row => row.proname === 'mob_battle_hit');
  const pvp = result.rows.find(row => row.proname === 'pvp_resolve');
  if (!mob || !pvp) throw new Error('Missing battle functions');
  playerCondition = condition(mob.prosrc, 0);
  mobCondition = condition(mob.prosrc, 1);
  pvpCondition = condition(pvp.prosrc, 0);
});
afterAll(async () => { await db.close(); });

async function evaluate(sql: string, accuracy: number, dodge: number) {
  const result = await db.query<{ eligible: boolean }>(sql, [accuracy, dodge]);
  return result.rows[0]?.eligible;
}
describe('attacker anti-uvorot versus defender uvorot', () => {
  it.each([
    [10, 20, true], [20, 20, false], [30, 20, false],
  ] as const)('player hits mob: accuracy %i, dodge %i => %s', async (accuracy, dodge, expected) => {
    expect(await evaluate(`SELECT (${playerCondition}) eligible FROM
      (SELECT $1::int adodge,999::int dodge) s,
      (SELECT $2::int dodge,0::int anti_dodge) m`, accuracy, dodge)).toBe(expected);
  });
  it.each([
    [10, 20, true], [20, 20, false], [30, 20, false],
  ] as const)('mob hits player: accuracy %i, dodge %i => %s', async (accuracy, dodge, expected) => {
    expect(await evaluate(`SELECT (${mobCondition}) eligible FROM
      (SELECT $1::int anti_dodge,999::int dodge) m,
      (SELECT $2::int dodge,0::int adodge) s`, accuracy, dodge)).toBe(expected);
  });
  it.each([
    [10, 20, true], [20, 20, false], [30, 20, false],
  ] as const)('duel/attack/group shared resolver: accuracy %i, dodge %i => %s', async (accuracy, dodge, expected) => {
    expect(await evaluate(`SELECT (${pvpCondition}) eligible FROM
      (SELECT jsonb_build_object('adodge',$1::int,'dodge',999) stats) a,
      (SELECT jsonb_build_object('dodge',$2::int,'adodge',0) stats) d`, accuracy, dodge)).toBe(expected);
  });
});
