export const LAB_SIZE = 51;
export const LAB_OPEN = 0;
export const LAB_WALL = 1;
export const LAB_GATE = 2;
export const LAB_SEED = 20261214;

/** Visual walking history only; never marks unseen neighbours or changes gameplay. */
export function labyrinthTrail(grid: Uint8Array, cells: number[]) {
  const trail = new Uint8Array(grid.length);
  for (const cell of cells) {
    if (Number.isInteger(cell) && cell >= 0 && cell < grid.length && grid[cell] !== LAB_WALL) trail[cell] = 1;
  }
  return trail;
}

/** Decoration kinds: 0 skull, 1 bones, 2 cobweb, 3 hanging spider, 4 blood stain. */
export type LabDecor = { cell: number; kind: number };
/** Skulls and bones are grounded objects, placed beside the walkable cell centre. */
export const labDecorSolid = (kind: number) => kind === 0 || kind === 1;
/** A burning torch hanging on the wall at `side` (index into the four directions) of an open cell. */
export type LabTorch = { cell: number; side: number };
/** Roaming creature spawn: 0 skeleton, 1 werewolf, 2 wraith. Presentation only. */
export type LabMob = { cell: number; kind: number };
export type Labyrinth = { size: number; grid: Uint8Array; start: number; exit: number; chests: number[]; gates: number[]; decor: LabDecor[]; torches: LabTorch[]; mobs: LabMob[] };

const STEPS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/** Keep grounded decor by the forest edge, leaving the centre free to walk past. */
export function labDecorPosition(lab: Labyrinth, item: LabDecor) {
  const x = item.cell % lab.size, y = Math.floor(item.cell / lab.size);
  if (!labDecorSolid(item.kind)) return { x: x + 0.5, y: y + 0.5 };
  const side = STEPS.find(([dx, dy]) => lab.grid[(y + dy) * lab.size + x + dx] === LAB_WALL) ?? STEPS[item.cell % 4] ?? STEPS[0];
  return { x: x + 0.5 + side[0] * 0.34, y: y + 0.5 + side[1] * 0.34 };
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: T[], rand: () => number) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const a = list[i] as T;
    list[i] = list[j] as T;
    list[j] = a;
  }
  return list;
}

/** Distance in steps from `from` to every reachable cell; gates count as passable. */
export function labyrinthDistances(grid: Uint8Array, size: number, from: number) {
  const dist = new Int32Array(size * size).fill(-1);
  const queue = [from];
  dist[from] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head] ?? 0;
    const cx = cur % size, cy = (cur - cx) / size;
    for (const [dx, dy] of STEPS) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const ni = ny * size + nx;
      if ((grid[ni] ?? LAB_WALL) === LAB_WALL || (dist[ni] ?? 0) >= 0) continue;
      dist[ni] = (dist[cur] ?? 0) + 1;
      queue.push(ni);
    }
  }
  return dist;
}

export function generateLabyrinth(seed = LAB_SEED, size = LAB_SIZE): Labyrinth {
  const rand = rng(seed);
  const grid = new Uint8Array(size * size).fill(LAB_WALL);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= size || y >= size ? LAB_WALL : grid[y * size + x] ?? LAB_WALL);
  const start = size + 1;
  grid[start] = LAB_OPEN;
  const stack = [start];
  while (stack.length > 0) {
    const cur = stack[stack.length - 1] ?? start;
    const cx = cur % size, cy = (cur - cx) / size;
    const options: number[] = [];
    STEPS.forEach(([dx, dy], d) => {
      const nx = cx + dx * 2, ny = cy + dy * 2;
      if (nx > 0 && ny > 0 && nx < size - 1 && ny < size - 1 && at(nx, ny) === LAB_WALL) options.push(d);
    });
    if (options.length === 0) { stack.pop(); continue; }
    const step = STEPS[options[Math.floor(rand() * options.length)] ?? 0] ?? STEPS[0];
    grid[(cy + step[1]) * size + cx + step[0]] = LAB_OPEN;
    const next = (cy + step[1] * 2) * size + cx + step[0] * 2;
    grid[next] = LAB_OPEN;
    stack.push(next);
  }
  // Extra passages so the forest has loops instead of one single path.
  for (let n = Math.floor(size * size * 0.03); n > 0; n--) {
    const x = 1 + Math.floor(rand() * (size - 2)), y = 1 + Math.floor(rand() * (size - 2));
    if ((x + y) % 2 === 0 || at(x, y) !== LAB_WALL) continue;
    const horizontal = y % 2 === 1;
    if (horizontal ? at(x - 1, y) === LAB_OPEN && at(x + 1, y) === LAB_OPEN : at(x, y - 1) === LAB_OPEN && at(x, y + 1) === LAB_OPEN) grid[y * size + x] = LAB_OPEN;
  }
  // Clearings.
  for (let n = 0; n < 7; n++) {
    const x = 3 + 2 * Math.floor(rand() * ((size - 9) / 2)), y = 3 + 2 * Math.floor(rand() * ((size - 9) / 2));
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) grid[(y + dy) * size + x + dx] = LAB_OPEN;
  }
  // Gates stand in one-cell doorways between two wall cells.
  const doorways: number[] = [];
  for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
    if ((x + y) % 2 === 0 || at(x, y) !== LAB_OPEN) continue;
    const ns = at(x, y - 1) === LAB_WALL && at(x, y + 1) === LAB_WALL && at(x - 1, y) === LAB_OPEN && at(x + 1, y) === LAB_OPEN;
    const ew = at(x - 1, y) === LAB_WALL && at(x + 1, y) === LAB_WALL && at(x, y - 1) === LAB_OPEN && at(x, y + 1) === LAB_OPEN;
    if ((ns || ew) && x + y > 8) doorways.push(y * size + x);
  }
  const gates: number[] = [];
  for (const cell of shuffle(doorways, rand)) {
    if (gates.length >= 44) break;
    const x = cell % size, y = (cell - x) / size;
    if (gates.some(g => Math.abs((g % size) - x) + Math.abs(Math.floor(g / size) - y) < 4)) continue;
    gates.push(cell);
    grid[cell] = LAB_GATE;
  }
  const dist = labyrinthDistances(grid, size, start);
  const deadEnds: number[] = [];
  for (let y = 1; y < size - 1; y += 2) for (let x = 1; x < size - 1; x += 2) {
    const open = STEPS.filter(([dx, dy]) => at(x + dx, y + dy) !== LAB_WALL).length;
    if (open === 1 && y * size + x !== start) deadEnds.push(y * size + x);
  }
  let exit = deadEnds[0] ?? size * size - size - 2;
  for (const cell of deadEnds) if ((dist[cell] ?? 0) > (dist[exit] ?? 0)) exit = cell;
  const chests = shuffle(deadEnds.filter(cell => cell !== exit && (dist[cell] ?? 0) > 10), rand).slice(0, 20);
  const taken = new Set([start, exit, ...chests]);
  const decor: LabDecor[] = [];
  // An obstacle is kept only where every other path cell stays reachable around it.
  const solid = new Set<number>();
  let pathCells = 0;
  for (let i = 0; i < grid.length; i++) if (grid[i] !== LAB_WALL) pathCells++;
  const connected = () => {
    const mark = new Uint8Array(grid.length), queue = [start];
    mark[start] = 1;
    for (let head = 0; head < queue.length; head++) {
      const cur = queue[head] ?? 0;
      for (const [dx, dy] of STEPS) {
        const ni = cur + dy * size + dx;
        if ((grid[ni] ?? LAB_WALL) === LAB_WALL || mark[ni] || solid.has(ni)) continue;
        mark[ni] = 1;
        queue.push(ni);
      }
    }
    return queue.length === pathCells - solid.size;
  };
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] !== LAB_OPEN || taken.has(i) || (dist[i] ?? 0) < 3 || rand() > 0.16) continue;
    let kind = Math.floor(rand() * 5);
    if (labDecorSolid(kind)) {
      solid.add(i);
      if (!connected()) { solid.delete(i); kind = kind === 0 ? 4 : 2; }
    }
    decor.push({ cell: i, kind });
  }
  const torches: LabTorch[] = [];
  const mobs: LabMob[] = [];
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] !== LAB_OPEN) continue;
    const x = i % size, y = (i - x) / size;
    if (rand() < 0.12) {
      const sides = STEPS.map((_, d) => d).filter(d => at(x + (STEPS[d]?.[0] ?? 0), y + (STEPS[d]?.[1] ?? 0)) === LAB_WALL);
      const side = sides[Math.floor(rand() * sides.length)];
      if (side !== undefined) torches.push({ cell: i, side });
    }
    if (mobs.length < 40 && !taken.has(i) && !solid.has(i) && (dist[i] ?? 0) > 12 && rand() < 0.035) mobs.push({ cell: i, kind: Math.floor(rand() * 3) });
  }
  return { size, grid, start, exit, chests, gates, decor, torches, mobs };
}
