import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const db = new PGlite();
const player = '00000000-0000-0000-0000-000000000001';
beforeAll(async () => {
  await db.exec(`SET check_function_bodies=false;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${player}'::uuid $$;
    CREATE TABLE profiles(id uuid PRIMARY KEY, login text, level int, gold int DEFAULT 0,
      exp int DEFAULT 0, wins int DEFAULT 0, losses int DEFAULT 0, draws int DEFAULT 0, vip_until timestamptz);
    CREATE TABLE mob_battles(id uuid PRIMARY KEY, user_id uuid, mob_id uuid, status text DEFAULT 'active',
      player_hp int DEFAULT 1000, player_max int DEFAULT 1000, mob_hp int DEFAULT 1, mob_max int DEFAULT 1,
      round int DEFAULT 1, log jsonb DEFAULT '[]', drop_note text, drop_item uuid, drop_rarity text,
      drop_owned_item uuid, drop_potion uuid);
    CREATE TABLE game_mobs(id uuid PRIMARY KEY, name text, level int, dodge int DEFAULT 0,
      anti_dodge int DEFAULT 0, anti_crit int DEFAULT 0, defense int DEFAULT 0,
      damage_min int DEFAULT 1, damage_max int DEFAULT 1, crit int DEFAULT 0);
    CREATE TABLE game_items(id uuid, level int, in_shop boolean, price_gold int);
    CREATE TABLE game_consumables(id uuid, kind text, potion_stat text, boost_pct int, created_at timestamptz);
    CREATE FUNCTION assert_game_access() RETURNS void LANGUAGE plpgsql AS $$ BEGIN END $$;
    CREATE FUNCTION apply_level_up(uuid) RETURNS int LANGUAGE sql AS $$ SELECT 0 $$;
    CREATE FUNCTION player_battle_stats(uuid) RETURNS TABLE(hp int,dmin int,dmax int,adodge int,dodge int,crit int,acrit int,def int)
      LANGUAGE sql AS $$ SELECT 1000,10000,10000,0,0,0,0,1000 $$;
    INSERT INTO profiles(id,login,level) VALUES('${player}','Test',2);
    INSERT INTO game_mobs(id,name,level) VALUES('${player}','Mob',1);`);
  await db.exec(readFileSync('src/test/fixtures/pre-random-gold.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0159_mob_random_gold_rewards.sql', 'utf8'));
});
afterAll(async () => { await db.close(); });

async function victories(vip: boolean) {
  await db.exec(`DELETE FROM mob_battles WHERE user_id='${player}';
    UPDATE profiles SET gold=0,wins=0,exp=0,vip_until=${vip ? "now()+interval '1 day'" : 'NULL'} WHERE id='${player}';
    INSERT INTO mob_battles(id,user_id,mob_id)
      SELECT md5(n::text)::uuid,'${player}','${player}' FROM generate_series(1,120) n;
    DO $$ DECLARE b record; BEGIN
      FOR b IN SELECT id FROM mob_battles LOOP
        WHILE EXISTS(SELECT 1 FROM mob_battles WHERE id=b.id AND status='active') LOOP
          PERFORM mob_battle_hit(b.id,0,0);
        END LOOP;
      END LOOP;
    END $$;`);
  const reward = await db.query<{ minimum: number; maximum: number; total: number; variants: number }>(
    'SELECT min(drop_gold)::int minimum,max(drop_gold)::int maximum,sum(drop_gold)::int total,count(DISTINCT drop_gold)::int variants FROM mob_battles',
  );
  const balance = await db.query<{ gold: number; wins: number; exp: number }>('SELECT gold,wins,exp FROM profiles');
  return { reward: reward.rows[0], balance: balance.rows[0] };
}

describe('real migrated mob victory gold', () => {
  it.each([false, true])('VIP=%s awards random integer 10–15 and credits the saved amount exactly', async vip => {
    const { reward, balance } = await victories(vip);
    expect(reward?.minimum).toBe(10);
    expect(reward?.maximum).toBe(15);
    expect(reward?.variants).toBe(6);
    expect(balance?.gold).toBe(reward?.total);
    expect(balance?.wins).toBe(120);
    expect(balance?.exp).toBe(120 * (vip ? 32 : 16));
  });
  it('finished battle cannot award or reroll gold a second time', async () => {
    await victories(false);
    const before = await db.query('SELECT gold FROM profiles');
    const battle = await db.query<{ id: string; drop_gold: number }>('SELECT id,drop_gold FROM mob_battles LIMIT 1');
    const row = battle.rows[0];
    if (!row) throw new Error('Missing completed battle');
    await expect(db.query('SELECT mob_battle_hit($1,0,0)', [row.id])).rejects.toThrow('Döyüş tapılmadı');
    expect((await db.query('SELECT gold FROM profiles')).rows).toEqual(before.rows);
    expect((await db.query<{ drop_gold: number }>('SELECT drop_gold FROM mob_battles WHERE id=$1', [row.id])).rows[0]?.drop_gold).toBe(row.drop_gold);
  });
});