// Royal Castle arena: a pure, deterministic simulation. Both players replay the same
// ordered card list, so the field stays identical without streaming unit positions.
export type CardId = "skeleton" | "archer" | "knight" | "vampire" | "golem" | "fireball";
export type Side = 0 | 1;
export type Lane = 0 | 1;
export type Deploy = { id: number; side: Side; card: CardId; lane: Lane; at: number; spent?: number | null; x?: number | null; y?: number | null };
type UnitCard = Exclude<CardId, "fireball">;
type UnitSpec = { hp: number; dmg: number; cd: number; speed: number; range: number; count: number; buildingsOnly?: boolean; lifesteal?: boolean };

export const TICK = 100;
export const MATCH_MS = 180000;
export const CARD_IDS: CardId[] = ["knight", "archer", "skeleton", "vampire", "golem", "fireball"];
export const CARDS: Record<CardId, { name: string; cost: number }> = {
  skeleton: { name: "Skelet", cost: 2 },
  archer: { name: "Oxatan", cost: 3 },
  knight: { name: "Cəngavər", cost: 3 },
  vampire: { name: "Qaniçən", cost: 4 },
  golem: { name: "Qolem", cost: 5 },
  fireball: { name: "Alov Şarı", cost: 4 },
};
const UNITS: Record<UnitCard, UnitSpec> = {
  skeleton: { hp: 90, dmg: 45, cd: 10, speed: 6, range: 40, count: 3 },
  archer: { hp: 230, dmg: 70, cd: 11, speed: 4.5, range: 220, count: 2 },
  knight: { hp: 1100, dmg: 130, cd: 12, speed: 4.5, range: 40, count: 1 },
  vampire: { hp: 750, dmg: 150, cd: 10, speed: 6, range: 40, count: 1, lifesteal: true },
  golem: { hp: 2600, dmg: 180, cd: 20, speed: 2.8, range: 40, count: 1, buildingsOnly: true },
};
export const LANE_X = [205, 795] as const;
/** Where a card may be dropped, in field units: fighters only on the owner's half, the fireball anywhere. Mirrors arena_deploy. */
export function dropSpot(side: Side, card: CardId, x: number, y: number): { x: number; y: number; lane: Lane } | null {
  if (card !== "fireball" && (side === 0 ? y < 500 : y > 500)) return null;
  const px = Math.round(Math.min(950, Math.max(50, x)));
  const [lo, hi] = card === "fireball" ? [40, 960] : side === 0 ? [540, 960] : [40, 460];
  return { x: px, y: Math.round(Math.min(hi, Math.max(lo, y))), lane: px < 500 ? 0 : 1 };
}
const AGGRO = 200, BLAST_DELAY = 10, BLAST_RADIUS = 140, BLAST_UNIT = 350, BLAST_BUILDING = 180;

export type Unit = { id: number; side: Side; lane: Lane; card: UnitCard; x: number; y: number; hp: number; max: number; cd: number; hit: number; atk: number; mv: number; tx: number; ty: number };
export type Building = { id: number; side: Side; kind: "tower" | "king"; lane: Lane | -1; x: number; y: number; hp: number; max: number; cd: number; hit: number; atk: number };
export type Blast = { id: number; side: Side; x: number; y: number; tick: number };
/** Presentation-only effects (shots, slashes, damage numbers, deaths); nothing in the simulation reads them. */
export type Fx = { id: number; kind: "arrow" | "ball" | "slash" | "num" | "die"; side: Side; card: UnitCard | null; x: number; y: number; tx: number; ty: number; n: number; tick: number };
export type ArenaState = { fx: Fx[]; fxId: number; tick: number; units: Unit[]; buildings: Building[]; blasts: Blast[]; nextId: number; cursor: number; lastId: number; winner: Side | 2 | null };

const flip = (side: Side, y: number) => (side === 0 ? y : 1000 - y);
export const sortDeploys = (list: Deploy[]) => [...list].sort((a, b) => a.at - b.at || a.id - b.id);

export function createArena(): ArenaState {
  const buildings: Building[] = [];
  let id = 0;
  for (const side of [0, 1] as const) {
    for (const lane of [0, 1] as const) buildings.push({ id: ++id, side, kind: "tower", lane, x: LANE_X[lane], y: flip(side, 790), hp: 1000, max: 1000, cd: 0, hit: -9, atk: -9 });
    buildings.push({ id: ++id, side, kind: "king", lane: -1, x: 500, y: flip(side, 900), hp: 2500, max: 2500, cd: 0, hit: -9, atk: -9 });
  }
  return { fx: [], fxId: 0, tick: 0, units: [], buildings, blasts: [], nextId: id, cursor: 0, lastId: 0, winner: null };
}

const addFx = (s: ArenaState, kind: Fx["kind"], side: Side, card: UnitCard | null, from: { x: number; y: number }, to: { x: number; y: number }, n: number) => {
  s.fx.push({ id: ++s.fxId, kind, side, card, x: from.x, y: from.y, tx: to.x, ty: to.y, n, tick: s.tick });
};
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
const enemyGoal = (s: ArenaState, side: Side, lane: Lane) => {
  const tower = s.buildings.find((b) => b.side !== side && b.kind === "tower" && b.lane === lane && b.hp > 0);
  return tower ?? s.buildings.find((b) => b.side !== side && b.kind === "king")!;
};

function spawn(s: ArenaState, d: Deploy) {
  if (d.card === "fireball") {
    // Lands on the most advanced enemy on the caster's half of that lane, otherwise on the lane's building.
    let aim: { x: number; y: number } | null = null;
    for (const u of s.units) {
      if (u.side === d.side || u.lane !== d.lane || u.hp <= 0) continue;
      const onMyHalf = d.side === 0 ? u.y > 500 : u.y < 500;
      if (onMyHalf && (!aim || (d.side === 0 ? u.y > aim.y : u.y < aim.y))) aim = u;
    }
    const goal = d.x != null && d.y != null ? { x: d.x, y: d.y } : aim ?? enemyGoal(s, d.side, d.lane);
    s.blasts.push({ id: ++s.nextId, side: d.side, x: goal.x, y: goal.y, tick: s.tick + BLAST_DELAY });
    return;
  }
  const spec = UNITS[d.card];
  const bx = d.x ?? LANE_X[d.lane], by = d.y ?? flip(d.side, 660), back = d.side === 0 ? 1 : -1;
  for (let i = 0; i < spec.count; i++) {
    const offset = (i - (spec.count - 1) / 2) * 44;
    s.units.push({ id: ++s.nextId, side: d.side, lane: d.lane, card: d.card, x: Math.min(970, Math.max(30, bx + offset)), y: by + back * (i % 2) * 22, hp: spec.hp, max: spec.hp, cd: 0, hit: -9, atk: -9, mv: -9, tx: 0, ty: 0 });
  }
}

function step(s: ArenaState, deploys: Deploy[]) {
  const tick = ++s.tick;
  while (s.cursor < deploys.length && deploys[s.cursor]!.at <= tick * TICK) {
    const d = deploys[s.cursor++]!;
    s.lastId = d.id;
    spawn(s, d);
  }
  for (const blast of s.blasts) {
    if (blast.tick !== tick) continue;
    for (const u of s.units) if (u.side !== blast.side && u.hp > 0 && dist(u, blast) <= BLAST_RADIUS) { u.hp -= BLAST_UNIT; u.hit = tick; addFx(s, "num", blast.side, null, u, u, BLAST_UNIT); }
    for (const b of s.buildings) if (b.side !== blast.side && b.hp > 0 && dist(b, blast) <= BLAST_RADIUS) { b.hp = Math.max(0, b.hp - BLAST_BUILDING); b.hit = tick; addFx(s, "num", blast.side, null, b, b, BLAST_BUILDING); }
  }
  s.blasts = s.blasts.filter((b) => b.tick + 6 > tick);
  s.fx = s.fx.filter((f) => f.tick + 8 > tick);

  for (const u of s.units) {
    if (u.hp <= 0) continue;
    const spec = UNITS[u.card];
    if (u.cd > 0) u.cd--;
    let target: Unit | Building | null = null, best = Math.max(AGGRO, spec.range + 20);
    if (!spec.buildingsOnly) for (const e of s.units) {
      if (e.side === u.side || e.hp <= 0) continue;
      const d = dist(u, e);
      if (d < best) { best = d; target = e; }
    }
    target ??= enemyGoal(s, u.side, u.lane);
    const radius = "kind" in target ? (target.kind === "king" ? 70 : 45) : 0;
    const d = dist(u, target);
    if (d <= spec.range + radius) {
      if (u.cd === 0 && target.hp > 0) {
        target.hp = Math.max(0, target.hp - spec.dmg);
        target.hit = tick; u.atk = tick; u.cd = spec.cd; u.tx = target.x; u.ty = target.y;
        addFx(s, spec.range > 100 ? "arrow" : "slash", u.side, u.card, u, target, spec.dmg);
        if (spec.lifesteal) u.hp = Math.min(u.max, u.hp + spec.dmg / 2);
      }
      continue;
    }
    // Stay on the lane (and its bridge) until the river is crossed.
    const crossed = u.side === 0 ? u.y < 440 : u.y > 560;
    const across = u.side === 0 ? target.y < 500 : target.y > 500;
    const dest = !crossed && across ? { x: LANE_X[u.lane], y: u.side === 0 ? 430 : 570 } : target;
    const gap = dist(u, dest);
    if (gap > 0) { const move = Math.min(spec.speed, gap); u.x += ((dest.x - u.x) / gap) * move; u.y += ((dest.y - u.y) / gap) * move; u.mv = tick; }
  }
  for (const b of s.buildings) {
    if (b.hp <= 0) continue;
    if (b.cd > 0) { b.cd--; continue; }
    const king = b.kind === "king";
    let target: Unit | null = null, best = king ? 280 : 260;
    for (const e of s.units) {
      if (e.side === b.side || e.hp <= 0) continue;
      const d = dist(b, e);
      if (d < best) { best = d; target = e; }
    }
    if (target) { target.hp -= king ? 80 : 70; target.hit = tick; b.atk = tick; b.cd = king ? 10 : 8; addFx(s, "ball", b.side, null, b, target, king ? 80 : 70); }
  }
  for (const u of s.units) if (u.hp <= 0) addFx(s, "die", u.side, u.card, u, u, 0);
  s.units = s.units.filter((u) => u.hp > 0);

  const kingDown = (side: Side) => s.buildings.some((b) => b.side === side && b.kind === "king" && b.hp <= 0);
  if (kingDown(0) || kingDown(1)) s.winner = kingDown(0) && kingDown(1) ? 2 : kingDown(0) ? 1 : 0;
  else if (tick * TICK >= MATCH_MS) {
    const towers = (side: Side) => s.buildings.filter((b) => b.side === side && b.kind === "tower" && b.hp > 0).length;
    const health = (side: Side) => s.buildings.reduce((sum, b) => sum + (b.side === side ? b.hp : 0), 0);
    const diff = towers(0) - towers(1) || health(0) - health(1);
    s.winner = diff > 0 ? 0 : diff < 0 ? 1 : 2;
  }
}

/** Advances to `toTick`; `deploys` must be sorted. Rebuilds from the start when a card arrives late. */
export function simulate(deploys: Deploy[], toTick: number, prev?: ArenaState): ArenaState {
  let s = prev;
  const stale = !s || s.tick > toTick || (s.cursor > 0 && deploys[s.cursor - 1]?.id !== s.lastId) || (s.cursor < deploys.length && deploys[s.cursor]!.at <= s.tick * TICK);
  if (stale || !s) s = createArena();
  while (s.tick < toTick && s.winner === null) step(s, deploys);
  return s;
}

const gain = (a: number, b: number) =>
  (Math.max(Math.min(b, 120000) - Math.min(a, 120000), 0) * 5) / 14 + (Math.max(Math.max(b, 120000) - Math.max(a, 120000), 0) * 5) / 7;
/** Energy in thousandths: starts at 5, +1 every 2.8s, doubled in the last minute, capped at 10. Mirrors arena_deploy. */
export function manaAt(spends: { spent: number; card: CardId }[], elapsed: number) {
  let mana = 5000, t = 0;
  for (const s of spends) { mana = Math.min(10000, mana + gain(t, s.spent)) - CARDS[s.card].cost * 1000; t = s.spent; }
  return Math.min(10000, mana + gain(t, Math.max(elapsed, t)));
}

/** A tournament battle must have a winner: an exact draw is decided by a coin fixed by the battle's id. */
export function arenaTourWinner(winner: Side | 2, matchId: string): Side {
  if (winner !== 2) return winner;
  return (parseInt(matchId.replace(/-/g, "").slice(0, 8), 16) % 2) as Side;
}
