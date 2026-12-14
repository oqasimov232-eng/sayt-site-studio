import { useCallback, useEffect, useRef, useState } from "react";
import { generateLabyrinth, labyrinthTrail, labDecorPosition, LAB_GATE, LAB_OPEN, LAB_WALL, type Labyrinth } from "@/lib/labyrinth";
import { hasBodyLayer, slotInfo } from "@/lib/items-data";
import type { Layer } from "@/components/character-figure";
import wallAsset from "@/assets/labyrinth/forest-oaks.webp.asset.json";
import wall2Asset from "@/assets/labyrinth/wall-thicket.webp.asset.json";
import floorAsset from "@/assets/labyrinth/forest-path.webp.asset.json";
import directionAsset from "@/assets/labyrinth/direction-stone.webp.asset.json";
import torchAsset from "@/assets/labyrinth/torch.webp.asset.json";
import mob0Asset from "@/assets/labyrinth/mob-skeleton.webp.asset.json";
import mob1Asset from "@/assets/labyrinth/mob-wolf.webp.asset.json";
import mob2Asset from "@/assets/labyrinth/mob-wraith.webp.asset.json";
import gateAsset from "@/assets/labyrinth/gate.webp.asset.json";
import skullAsset from "@/assets/labyrinth/skull.webp.asset.json";
import bonesAsset from "@/assets/labyrinth/bones.webp.asset.json";
import webAsset from "@/assets/labyrinth/web.webp.asset.json";
import spiderAsset from "@/assets/labyrinth/spider.webp.asset.json";
import chestAsset from "@/assets/labyrinth/chest.webp.asset.json";
import bossAsset from "@/assets/labyrinth/boss.webp.asset.json";
import portalAsset from "@/assets/labyrinth/portal.webp.asset.json";
import baseBody from "@/assets/game-base-body-wide.png.asset.json";

const W = 320, H = 420, HOR = 188, PLANE = 0.66, UNIT = W / (2 * PLANE), TOP = 1.15, BOT = 0.5, BACK = 0.3;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const DIR_NAMES = ["Şimal", "Şərq", "Cənub", "Qərb"] as const;
/** Moonlit haze: distant things fade into this colour instead of pure black. */
const FOG_R = 28, FOG_G = 50, FOG_B = 60, FOG_STEPS = 10, FOG_FAR = 26, FOG_MAX = 0.84;
const MOVE_MS = 360, TURN_MS = 400, GATE_MS = 800, IDLE_MS = 66, MOB_MS = 1250, HERO_PX = 208;
const DECOR_MSG = [
  "Yerdə quru kəllə var. Kimsə buradan çıxa bilməyib.",
  "Ayağınızın altında sümüklər xırçıldadı.",
  "Üzünüzə yapışqan hörümçək toru dəydi.",
  "Başınızın üstündən iri hörümçək sallanır!",
  "Daşların üstündə təzə qan izi var...",
] as const;
const AMBIENT = [
  "Qaranlıqdan xırıltılı səs gəlir...",
  "Məşəliniz titrədi, kölgələr tərpəndi.",
  "Uzaqda zəncir cingiltisi eşidildi.",
  "Arxanızda quru budaq qırıldı.",
  "Soyuq meh boynunuzdan keçdi.",
  "Ağacların arasında nəsə tərpəndi.",
] as const;
/** Roaming creatures by kind. Size is a share of the wall height; wraiths hover. */
const MOB_ART = [
  { url: mob0Asset.url, scale: 0.68, float: false, name: "Skelet döyüşçü" },
  { url: mob1Asset.url, scale: 0.64, float: false, name: "Canavar-qurd" },
  { url: mob2Asset.url, scale: 0.68, float: true, name: "Meşə ruhu" },
] as const;

type Act = "forward" | "back" | "left" | "right";
type Mob = { idx: number; kind: number; home: number; x: number; y: number; tx: number; ty: number; dir: number; t0: number; moving: boolean; wait: number };
type Game = {
  lab: Labyrinth; grid: Uint8Array; seen: Uint8Array; trail: Uint8Array; decor: Uint8Array; chests: Set<number>; chestIdx: Map<number, number>; mobs: Mob[];
  key: string; seed: number; bossDead: boolean; bossX: number; bossY: number; busy: boolean; grace: number;
  x: number; y: number; d: number;
  fx: number; fy: number; fa: number; tx: number; ty: number; ta: number; t0: number; dur: number; anim: 0 | 1 | 2;
  gate: { i: number; t0: number } | null; queue: Act | null; steps: number; found: number; done: boolean;
};
type Hud = { steps: number; found: number; total: number; d: number; x: number; y: number; msg: string };
type Hero = { canvas: HTMLCanvasElement };
/** Sprite to draw: mode 0 stands on the ground, 1 hangs from the canopy, 2 is a wall torch. */
type Thing = { depth: number; sx: number; img: HTMLImageElement; scale: number; mode: 0 | 1 | 2; lift: number; sway: number; tol: number };

/** The server's view of the run: which chests are open, which creatures are beaten and where the hero stood. */
export type LabRun = { key: string; seed: number; chests: number[]; mobs: number[]; bossDead: boolean; pos: number | null; dir: number | null };
/** Server-confirmed actions. The view only walks; rewards, fights and the exit are decided by these calls. */
export type LabEvents = {
  chest: (idx: number, pos: number, dir: number) => Promise<string>;
  fight: (idx: number, kind: number, pos: number, dir: number) => Promise<void>;
  exit: (pos: number, dir: number) => Promise<void>;
};
const errorText = (error: unknown) => error instanceof Error ? error.message : "Əməliyyat alınmadı.";
function savedPlace(key: string) {
  try {
    const [pos, dir] = (window.sessionStorage.getItem(`lab-pos:${key}`) ?? "").split(",").map(Number);
    return pos !== undefined && dir !== undefined && Number.isInteger(pos) && Number.isInteger(dir) ? { pos, dir } : null;
  } catch { return null; }
}
function savePlace(g: Game) {
  try { window.sessionStorage.setItem(`lab-pos:${g.key}`, `${g.y * g.lab.size + g.x},${g.d}`); } catch { /* the server still keeps the last event place */ }
}

function saveTrail(g: Game) {
  // A run-scoped visual cache, not authoritative position, rewards or player state.
  try { window.sessionStorage.setItem(`lab-trail:${g.key}:${g.seed}`, Array.from(g.trail.keys()).filter(i => g.trail[i]).join(",")); } catch { /* walking remains immediate */ }
}

function newGame(run: LabRun): Game {
  const lab = generateLabyrinth(run.seed);
  const place = savedPlace(run.key) ?? (run.pos !== null ? { pos: run.pos, dir: run.dir ?? 0 } : null);
  const valid = place !== null && place.pos !== lab.exit && (lab.grid[place.pos] ?? LAB_WALL) !== LAB_WALL;
  const cell = valid ? place.pos : lab.start;
  const x = cell % lab.size, y = Math.floor(cell / lab.size);
  const d = valid ? place.dir & 3 : (lab.grid[lab.start + 1] ?? LAB_WALL) === LAB_WALL ? 2 : 1;
  const a = d * Math.PI / 2;
  const decor = new Uint8Array(lab.size * lab.size);
  for (const item of lab.decor) decor[item.cell] = item.kind + 1;
  const mobs = lab.mobs.map((m, n): Mob => {
    const mx = m.cell % lab.size, my = Math.floor(m.cell / lab.size);
    return { idx: n, kind: m.kind, home: m.cell, x: mx, y: my, tx: mx, ty: my, dir: n % 4, t0: 0, moving: false, wait: 0 };
  }).filter(m => !run.mobs.includes(m.idx));
  const grid = lab.grid.slice();
  grid[cell] = LAB_OPEN;
  let cells: number[] = [];
  try { cells = (window.sessionStorage.getItem(`lab-trail:${run.key}:${run.seed}`) ?? "").split(",").filter(Boolean).slice(0, grid.length).map(Number); } catch { /* use this visit's trail */ }
  const trail = labyrinthTrail(grid, [...cells, cell]);
  // The forest king guards the portal from the only path that leads to it.
  const ex = lab.exit % lab.size, ey = Math.floor(lab.exit / lab.size);
  const front = DIRS.find(([dx, dy]) => (lab.grid[(ey + dy) * lab.size + ex + dx] ?? LAB_WALL) !== LAB_WALL) ?? DIRS[0];
  return {
    lab, grid, seen: trail.slice(), trail, decor, chests: new Set(lab.chests.filter((_, i) => !run.chests.includes(i))), chestIdx: new Map(lab.chests.map((c, i) => [c, i])), mobs,
    key: run.key, seed: run.seed, bossDead: run.bossDead, bossX: ex + 0.5 + front[0] * 0.3, bossY: ey + 0.5 + front[1] * 0.3, busy: false, grace: performance.now() + 5000,
    x, y, d, fx: x, fy: y, fa: a, tx: x, ty: y, ta: a, t0: 0, dur: 1, anim: 0, gate: null, queue: null, steps: 0, found: run.chests.length, done: false,
  };
}

/** Creatures wander the paths and slowly stalk the hero when close; the one that reaches the hero is returned to start a fight. */
function moveMobs(g: Game, now: number) {
  const S = g.lab.size;
  let attacker: Mob | null = null;
  for (const m of g.mobs) {
    if (m.moving && now - m.t0 >= MOB_MS) { m.x = m.tx; m.y = m.ty; m.moving = false; m.wait = now + 350 + Math.random() * 900; }
    if (m.moving || now < m.wait) continue;
    const far = Math.abs(g.x - m.x) + Math.abs(g.y - m.y);
    if (far <= 1) {
      if (!g.done && !g.busy && now > g.grace && g.anim === 0) attacker ??= m;
      m.wait = now + 600;
      continue;
    }
    if (far > 16) { m.wait = now + 1200; continue; }
    let best = -1, score = Infinity;
    for (let d = 0; d < 4; d++) {
      const step = DIRS[d] ?? DIRS[0], nx = m.x + step[0], ny = m.y + step[1], ni = ny * S + nx;
      if ((g.grid[ni] ?? LAB_WALL) !== LAB_OPEN || (nx === g.x && ny === g.y)) continue;
      if (g.mobs.some(o => o !== m && o.tx === nx && o.ty === ny)) continue;
      const s = far <= 6 ? Math.abs(g.x - nx) + Math.abs(g.y - ny) + Math.random() * 0.8 : (d === m.dir ? 0 : d === (m.dir + 2) % 4 ? 3 : 1) + Math.random() * 1.6;
      if (s < score) { score = s; best = d; }
    }
    if (best < 0) { m.wait = now + 800; continue; }
    const step = DIRS[best] ?? DIRS[0];
    m.tx = m.x + step[0]; m.ty = m.y + step[1]; m.dir = best; m.t0 = now; m.moving = true;
  }
  return attacker;
}

/** Living fire: layered tongues that lick and sway, a pulsing glow and rising sparks. `r` is half the fire's width. */
function flame(c: CanvasRenderingContext2D, x: number, y: number, r: number, now: number, seed: number, glow: boolean) {
  c.save();
  c.globalCompositeOperation = "lighter";
  if (glow) {
    const rad = r * (5.2 + 0.6 * Math.sin(now * 0.019 + seed)), light = c.createRadialGradient(x, y - r, 0, x, y - r, rad);
    light.addColorStop(0, "rgba(255,170,70,.34)"); light.addColorStop(0.45, "rgba(255,120,30,.12)"); light.addColorStop(1, "rgba(255,100,20,0)");
    c.fillStyle = light; c.fillRect(x - rad, y - r - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 4; i++) {
    const t = now * 0.011 + seed + i * 1.9;
    const h = r * (3.5 - i * 0.75) * (0.82 + 0.18 * Math.sin(t * 1.7)), w = r * (1 - i * 0.2);
    const tip = Math.sin(t) * r * 0.5 + Math.sin(t * 2.3) * r * 0.22;
    c.fillStyle = FLAME[i] ?? FLAME[0];
    c.beginPath(); c.moveTo(x - w, y);
    c.bezierCurveTo(x - w * 1.25, y - h * 0.45, x + tip * 0.5 - w * 0.3, y - h * 0.7, x + tip, y - h);
    c.bezierCurveTo(x + tip * 0.5 + w * 0.3, y - h * 0.7, x + w * 1.25, y - h * 0.45, x + w, y);
    c.quadraticCurveTo(x, y + w * 0.6, x - w, y);
    c.fill();
  }
  for (let i = 0; i < 6; i++) {
    const life = (now * 0.0008 + seed * 0.37 + i * 0.173) % 1, dot = Math.max(1, r * 0.14);
    c.fillStyle = `rgba(255,${190 - life * 90},70,${0.9 * (1 - life)})`;
    c.fillRect(x + Math.sin(i * 12.9 + seed + life * 5) * r * 1.3, y - r * 2 - life * r * 5.5, dot, dot);
  }
  c.restore();
}
const FLAME = ["rgba(255,70,10,.5)", "rgba(255,130,20,.55)", "rgba(255,200,60,.6)", "rgba(255,245,190,.7)"] as const;

function sprite(size: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const c = canvas.getContext("2d");
  if (c) draw(c);
  return canvas;
}
const oval = (c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill(); };

/** Painted decor by kind: skulls, skeleton, cobweb, hanging spider. Size is a share of the wall height. */
const DECOR_ART = [{ url: skullAsset.url, scale: 0.28 }, { url: bonesAsset.url, scale: 0.42 }, { url: webAsset.url, scale: 0.6 }, { url: spiderAsset.url, scale: 0.4 }] as const;
/**
 * Wall texture pre-blended with every haze level, so a column is one draw.
 * `ragged` cuts a leafy silhouette out of the top edge: walls end in treetops instead of a flat box edge.
 */
function shades(img: HTMLImageElement, ragged: boolean) {
  const base = sprite(256, c => {
    c.drawImage(img, 0, 0, 256, 256);
    c.globalCompositeOperation = "lighter"; c.globalAlpha = 0.28; c.drawImage(img, 0, 0, 256, 256);
    c.globalAlpha = 1;
    if (!ragged) return;
    c.globalCompositeOperation = "destination-out";
    const turn = Math.PI * 2 / 256;
    for (let x = 0; x < 256; x++) {
      const leaf = Math.abs(Math.sin(x * turn * 9.5)) * 9 + Math.abs(Math.sin(x * turn * 23 + 1.7)) * 5;
      const cut = 12 + 9 * Math.sin(x * turn * 3 + 0.6) + 6 * Math.sin(x * turn * 7 + 2.1) + leaf;
      c.fillRect(x, 0, 1, Math.max(2, cut));
    }
  });
  return Array.from({ length: FOG_STEPS + 1 }, (_, level) => level === 0 ? base : sprite(256, c => {
    c.drawImage(base, 0, 0);
    c.globalCompositeOperation = "source-atop";
    c.fillStyle = `rgba(${FOG_R},${FOG_G},${FOG_B},${level / FOG_STEPS * FOG_MAX})`;
    c.fillRect(0, 0, 256, 256);
  }));
}
/** Picture as raw 256x256 pixels for the per-pixel ground and canopy; null when the browser refuses to read it. */
function texels(img: HTMLImageElement) {
  const canvas = sprite(256, c => c.drawImage(img, 0, 0, 256, 256));
  try {
    const data = canvas.getContext("2d")?.getImageData(0, 0, 256, 256);
    return data ? new Uint32Array(data.data.buffer) : null;
  } catch { return null; }
}
const ready = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0;
/** Base mannequin without its white backdrop: only white connected to the picture edge is removed. */
function cutout(img: HTMLImageElement) {
  return sprite(280, c => {
    c.canvas.width = 140;
    c.drawImage(img, 0, 0, 140, 280);
    try {
      const data = c.getImageData(0, 0, 140, 280), d = data.data, stack: number[] = [];
      const white = (i: number) => (d[i * 4 + 3] ?? 0) > 0 && Math.min(d[i * 4] ?? 0, d[i * 4 + 1] ?? 0, d[i * 4 + 2] ?? 0) > 226;
      for (let x = 0; x < 140; x++) stack.push(x, 279 * 140 + x);
      for (let y = 0; y < 280; y++) stack.push(y * 140, y * 140 + 139);
      while (stack.length > 0) {
        const i = stack.pop() ?? 0;
        if (!white(i)) continue;
        d[i * 4 + 3] = 0;
        const x = i % 140;
        if (x > 0) stack.push(i - 1);
        if (x < 139) stack.push(i + 1);
        if (i >= 140) stack.push(i - 140);
        if (i < 279 * 140) stack.push(i + 140);
      }
      c.putImageData(data, 0, 0);
    } catch { /* keep the plain picture */ }
  });
}

export function LabyrinthView({ layers, run, events }: { layers: Layer[]; run: LabRun; events: LabEvents }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const heroRef = useRef<Hero | null>(null);
  const kickRef = useRef<() => void>(() => undefined);
  const layersRef = useRef(layers);
  layersRef.current = layers;
  const runRef = useRef(run);
  runRef.current = run;
  const eventsRef = useRef(events);
  eventsRef.current = events;
  const layerKey = layers.map(l => l.key).join(",");
  const [hud, setHud] = useState<Hud | null>(null);

  const sync = useCallback((msg: string) => {
    const g = gameRef.current;
    if (!g) return;
    setHud({ steps: g.steps, found: g.found, total: g.lab.chests.length, d: g.d, x: g.x, y: g.y, msg });
  }, []);

  // One fight request at a time; the walk stays frozen until the battle page opens or the server refuses.
  const startFight = useCallback((idx: number, kind: number) => {
    const g = gameRef.current;
    if (!g || g.busy) return;
    g.busy = true; g.queue = null;
    sync(idx === -1 ? "Meşə Hökmdarı yolunuzu kəsdi! Döyüş başlayır..." : `${MOB_ART[kind]?.name ?? "Canavar"} sizə hücum etdi! Döyüş başlayır...`);
    eventsRef.current.fight(idx, kind, g.y * g.lab.size + g.x, g.d).catch((error: unknown) => { g.busy = false; g.grace = performance.now() + 4000; sync(errorText(error)); });
  }, [sync]);

  const act = useCallback((kind: Act) => {
    const g = gameRef.current;
    if (!g || g.busy) return;
    if (g.anim !== 0 || g.gate) { g.queue = kind; return; }
    const now = performance.now();
    if (kind === "left" || kind === "right") {
      const turn = kind === "left" ? -1 : 1;
      g.fa = g.d * Math.PI / 2; g.ta = g.fa + turn * Math.PI / 2;
      g.d = (g.d + turn + 4) % 4; g.fx = g.tx = g.x; g.fy = g.ty = g.y;
      g.t0 = now; g.dur = TURN_MS; g.anim = 2;
      kickRef.current();
      return;
    }
    const step = DIRS[kind === "back" ? (g.d + 2) % 4 : g.d] ?? DIRS[0];
    const nx = g.x + step[0], ny = g.y + step[1], ni = ny * g.lab.size + nx, cell = g.grid[ni] ?? LAB_WALL;
    if (cell === LAB_WALL) { sync("Qarşıda keçilməz meşədir."); return; }
    // A gate opens by itself; the step is taken as soon as it is out of the way.
    if (cell === LAB_GATE) { g.gate = { i: ni, t0: now }; g.queue = kind; sync("Qədim darvaza cırıltı ilə özü açılır..."); kickRef.current(); return; }
    const foe = g.mobs.find(m => (m.x === nx && m.y === ny) || (m.tx === nx && m.ty === ny));
    if (foe) { startFight(foe.idx, foe.kind); return; }
    if (ni === g.lab.exit && !g.bossDead) { startFight(-1, 3); return; }
    g.fx = g.x; g.fy = g.y; g.tx = nx; g.ty = ny; g.fa = g.ta = g.d * Math.PI / 2;
    g.x = nx; g.y = ny; g.steps++;
    g.t0 = now; g.dur = MOVE_MS; g.anim = 1;
    kickRef.current();
  }, [sync, startFight]);

  // The player's own equipped figure, drawn exactly as on the warrior page.
  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 140; canvas.height = 280;
    const c = canvas.getContext("2d");
    if (!c) return;
    // Crisp copy shown in the forest: a dark outline and a light lift keep the figure clear against the trees.
    const out = document.createElement("canvas"), mask = document.createElement("canvas");
    out.width = mask.width = 140; out.height = mask.height = 280;
    const oc = out.getContext("2d"), mc = mask.getContext("2d");
    const hero: Hero = { canvas: oc && mc ? out : canvas };
    heroRef.current = hero;
    let alive = true, body: HTMLCanvasElement | null = null;
    const image = (src: string) => { const img = new Image(); img.src = src; return img; };
    const parts = [
      { slot: "", z: 0, x: 0, y: 0, scale: 100, img: image(baseBody.url) },
      ...layersRef.current.filter(l => l.layer_url && hasBodyLayer(l.slot)).map(l => ({ slot: l.slot, z: slotInfo(l.slot).z, x: l.layer_x, y: l.layer_y, scale: l.layer_scale, img: image(l.layer_url) })),
    ].sort((l, r) => l.z - r.z);
    const paint = () => {
      if (!alive) return;
      c.clearRect(0, 0, 140, 280);
      for (const part of parts) {
        if (!ready(part.img)) continue;
        const w = 140 * part.scale / 100, h = w * part.img.naturalHeight / part.img.naturalWidth;
        if (part.z === 0) c.drawImage(body ??= cutout(part.img), 0, 0);
        else c.drawImage(part.img, part.x, part.y, w, h);
      }
      if (oc && mc) {
        mc.globalCompositeOperation = "source-over"; mc.clearRect(0, 0, 140, 280); mc.drawImage(canvas, 0, 0);
        mc.globalCompositeOperation = "source-in"; mc.fillStyle = "#050809"; mc.fillRect(0, 0, 140, 280);
        oc.globalCompositeOperation = "source-over"; oc.globalAlpha = 1; oc.clearRect(0, 0, 140, 280);
        for (const [dx, dy] of [[-1.4, 0], [1.4, 0], [0, -1.4], [0, 1.4], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const) oc.drawImage(mask, dx, dy);
        oc.drawImage(canvas, 0, 0);
        oc.globalCompositeOperation = "lighter"; oc.globalAlpha = 0.16; oc.drawImage(canvas, 0, 0);
      }
      kickRef.current();
    };
    for (const part of parts) part.img.onload = paint;
    paint();
    return () => { alive = false; };
  }, [layerKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const world = document.createElement("canvas");
    world.width = W; world.height = H;
    const wctx = world.getContext("2d");
    if (!canvas || !ctx || !wctx) return;
    gameRef.current = newGame(runRef.current);
    const frame = wctx.createImageData(W, H);
    const pixels = new Uint32Array(frame.data.buffer);
    const zbuf = new Float32Array(W), gateD = new Float32Array(W), gateTx = new Int16Array(W);
    const load = (src: string) => { const img = new Image(); img.onload = () => kickRef.current(); img.src = src; return img; };
    const wallImg = load(wallAsset.url), wall2Img = load(wall2Asset.url), gateImg = load(gateAsset.url), floorImg = load(floorAsset.url);
    let wallSet: HTMLCanvasElement[] | null = null, wall2Set: HTMLCanvasElement[] | null = null, gateSet: HTMLCanvasElement[] | null = null;
    let floorTex: Uint32Array | null = null, leafTex: Uint32Array | null = null, floorTried = false, leafTried = false;
    const chest = load(chestAsset.url), portal = load(portalAsset.url), torchImg = load(torchAsset.url), bossImg = load(bossAsset.url);
    // Sprites get a light lift once, so creatures and chests read as clear colour instead of dark shapes.
    const vivid = new Map<HTMLImageElement, HTMLCanvasElement>();
    const bright = (img: HTMLImageElement) => {
      let copy = vivid.get(img);
      if (!copy) {
        copy = document.createElement("canvas");
        copy.width = img.naturalWidth; copy.height = img.naturalHeight;
        const c = copy.getContext("2d");
        if (c) { c.drawImage(img, 0, 0); c.globalCompositeOperation = "lighter"; c.globalAlpha = 0.3; c.drawImage(img, 0, 0); }
        vivid.set(img, copy);
      }
      return copy;
    };
    const decorImg = DECOR_ART.map(art => load(art.url)), mobImg = MOB_ART.map(art => load(art.url));
    const cam = { x: 0, y: 0, dirx: 0, diry: -1, plx: PLANE, ply: 0, hor: HOR, a: 0 };
    const things: Thing[] = [];
    const vignette = ctx.createRadialGradient(W / 2, H * 0.55, 110, W / 2, H * 0.55, 320);
    vignette.addColorStop(0, "rgba(0,0,0,0)"); vignette.addColorStop(0.6, "rgba(0,4,5,.08)"); vignette.addColorStop(1, "rgba(0,4,5,.24)");
    const torch = ctx.createRadialGradient(W / 2, H - 120, 10, W / 2, H - 120, 230);
    torch.addColorStop(0, "rgba(255,180,90,.3)"); torch.addColorStop(1, "rgba(255,170,80,0)");
    let raf = 0, timer = 0, alive = true, dirty = true;

    // Ground, canopy, tree walls and gates: redrawn only when the hero moves.
    const renderWorld = (now: number) => {
      const g = gameRef.current;
      if (!g) return;
      if (!wallSet && ready(wallImg)) wallSet = shades(wallImg, true);
      if (!wall2Set && ready(wall2Img)) wall2Set = shades(wall2Img, true);
      if (!gateSet && ready(gateImg)) gateSet = shades(gateImg, false);
      if (!floorTried && ready(floorImg)) { floorTried = true; floorTex = texels(floorImg); }
      if (!leafTried && ready(wall2Img)) { leafTried = true; leafTex = texels(wall2Img); }
      const S = g.lab.size, grid = g.grid, seen = g.seen, decor = g.decor, ground = floorTex, leaves = leafTex;
      let k = g.anim === 0 ? 1 : Math.min(1, (now - g.t0) / g.dur);
      const raw = k;
      k = k * k * (3 - 2 * k);
      const px = g.fx + (g.tx - g.fx) * k, py = g.fy + (g.ty - g.fy) * k, a = g.fa + (g.ta - g.fa) * k;
      const dirx = Math.sin(a), diry = -Math.cos(a), plx = Math.cos(a) * PLANE, ply = Math.sin(a) * PLANE;
      const bob = g.anim === 1 ? Math.sin(raw * Math.PI * 2) : 0;
      const camx = px + 0.5 - dirx * BACK, camy = py + 0.5 - diry * BACK;
      const hor = HOR + bob * 2.5;
      cam.x = camx; cam.y = camy; cam.dirx = dirx; cam.diry = diry; cam.plx = plx; cam.ply = ply; cam.hor = hor; cam.a = a;
      seen[g.y * S + g.x] = 1;

      // Forest path below, moonlit canopy above.
      for (let y = 0; y < H; y++) {
        const below = y > hor, p = Math.max(0.5, below ? y - hor : hor - y);
        const rowDist = UNIT * (below ? BOT : TOP) / p;
        const haze = Math.min(1, rowDist / FOG_FAR) * FOG_MAX, clear = 1 - haze;
        let sx = camx + rowDist * (dirx - plx), sy = camy + rowDist * (diry - ply);
        const stepX = rowDist * 2 * plx / W, stepY = rowDist * 2 * ply / W;
        let o = y * W;
        for (let x = 0; x < W; x++, o++, sx += stepX, sy += stepY) {
          let h = Math.imul(Math.floor(sx * 11), 73856093) ^ Math.imul(Math.floor(sy * 11), 19349663);
          h = (h ^ (h >>> 13)) & 255;
          let r: number, gg: number, b: number;
          if (below) {
            const cx = Math.floor(sx), cy = Math.floor(sy), ex = sx - cx - 0.5, ey = sy - cy - 0.5;
            if (cx >= 0 && cy >= 0 && cx < S && cy < S && decor[cy * S + cx] === 5 && ex * ex + ey * ey < 0.07 + (h & 31) / 500) { r = 120 + (h >> 3); gg = 8; b = 12; }
            else if (ground) {
              const t = ground[((Math.floor(sy * 128) & 255) << 8) | (Math.floor(sx * 128) & 255)] ?? 0;
              r = t & 255; gg = (t >> 8) & 255; b = (t >> 16) & 255;
            } else { r = 84 + (h >> 4); gg = 78 + (h >> 4); b = 60 + (h >> 5); }
          } else {
            // Leafy canopy with soft moonlit gaps.
            const moon = Math.sin(sx * 1.9) * Math.sin(sy * 2.3) + Math.sin(sx * 0.7 + sy * 1.1) * 0.5;
            if (leaves) {
              const t = leaves[((Math.floor(sy * 128) & 255) << 8) | (Math.floor(sx * 128) & 255)] ?? 0;
              r = (t & 255) * 0.5; gg = ((t >> 8) & 255) * 0.55; b = ((t >> 16) & 255) * 0.5;
            } else { r = 12 + (h >> 4); gg = 34 + (h >> 3); b = 20 + (h >> 4); }
            if (moon > 0.75) { const lightK = Math.min(1, (moon - 0.75) * 3); r += (70 - r) * lightK; gg += (98 - gg) * lightK; b += (140 - b) * lightK; }
          }
          r = FOG_R * haze + r * clear; gg = FOG_G * haze + gg * clear; b = FOG_B * haze + b * clear;
          pixels[o] = 0xff000000 | (b << 16) | (gg << 8) | r;
        }
      }
      wctx.putImageData(frame, 0, 0);

      // Ivy-covered tree walls and gates.
      const opening = g.gate;
      for (let x = 0; x < W; x++) {
        const cX = 2 * x / W - 1, rx = dirx + plx * cX, ry = diry + ply * cX;
        let mx = Math.floor(camx), my = Math.floor(camy);
        const ddx = Math.abs(1 / rx), ddy = Math.abs(1 / ry);
        const stx = rx < 0 ? -1 : 1, sty = ry < 0 ? -1 : 1;
        let sdx = rx < 0 ? (camx - mx) * ddx : (mx + 1 - camx) * ddx, sdy = ry < 0 ? (camy - my) * ddy : (my + 1 - camy) * ddy;
        let side = 0, hit = 0, perp = 40, tex = 0;
        gateD[x] = 0;
        for (let n = 0; n < 60; n++) {
          if (sdx < sdy) { sdx += ddx; mx += stx; side = 0; } else { sdy += ddy; my += sty; side = 1; }
          if (mx < 0 || my < 0 || mx >= S || my >= S) break;
          const i = my * S + mx, v = grid[i] ?? LAB_WALL;
          if (n < 8) seen[i] = 1;
          if (v === LAB_OPEN) continue;
          const d = side === 0 ? sdx - ddx : sdy - ddy;
          let wx = side === 0 ? camy + d * ry : camx + d * rx;
          wx -= Math.floor(wx);
          if (v === LAB_GATE && opening && opening.i === i) { gateD[x] = d; gateTx[x] = wx * 255; continue; }
          hit = v; perp = Math.max(0.05, d); tex = Math.floor(wx * 255);
          break;
        }
        zbuf[x] = perp;
        if (hit === 0) continue;
        const lineH = UNIT / perp;
        // Vary the treeline but anchor every root to the ground: no flat box roof.
        const treeTop = hit === LAB_GATE ? TOP : TOP * (0.9 + 0.15 * Math.sin(mx * 1.7 + my * 2.3));
        const top = hor - lineH * treeTop, height = lineH * (treeTop + BOT);
        const level = Math.min(FOG_STEPS, Math.floor((perp / FOG_FAR + (side ? 0.08 : 0)) * FOG_STEPS));
        // Neighbouring cells mirror the picture, so trunks continue across cell borders without a seam.
        const img = hit === LAB_GATE ? gateSet?.[level] : ((mx * 7 + my * 13) % 7 === 0 ? wall2Set : wallSet)?.[level];
        if (img) wctx.drawImage(img, hit === LAB_WALL && ((mx + my) & 1) === 1 ? 255 - tex : tex, 0, 1, 256, x, top, 1, height);
        else { wctx.fillStyle = "#1c4a2f"; wctx.fillRect(x, top, 1, height); }
      }

      // Opening gate fades and rises.
      const gateLit = gateSet?.[0];
      if (opening && gateLit) {
        const t = Math.min(1, (now - opening.t0) / GATE_MS);
        wctx.globalAlpha = 1 - t * 0.9;
        for (let x = 0; x < W; x++) {
          const d = gateD[x] ?? 0;
          if (d <= 0) continue;
          const lineH = UNIT / Math.max(0.05, d), height = lineH * (TOP + BOT);
          wctx.drawImage(gateLit, gateTx[x] ?? 0, 0, 1, 256, x, hor - lineH * TOP - t * height * 0.8, 1, height);
        }
        wctx.globalAlpha = 1;
      }
    };

    // Living layer over the cached world: wall torches, roaming creatures, chests, bones, cobwebs and the portal.
    const drawThings = (g: Game, now: number) => {
      const S = g.lab.size, camx = cam.x, camy = cam.y, dirx = cam.dirx, diry = cam.diry, plx = cam.plx, ply = cam.ply, hor = cam.hor;
      const inv = 1 / (plx * diry - dirx * ply);
      things.length = 0;
      const add = (wxp: number, wyp: number, img: HTMLImageElement | undefined, scale: number, mode: 0 | 1 | 2, lift: number, sway: number, tol: number) => {
        if (!img || !ready(img)) return;
        const rx = wxp - camx, ry = wyp - camy;
        if (rx * rx + ry * ry > 170) return;
        const depth = inv * (-ply * rx + plx * ry);
        if (depth > 0.2 && depth < 13) things.push({ depth, sx: W / 2 * (1 + inv * (diry * rx - dirx * ry) / depth), img, scale, mode, lift, sway, tol });
      };
      const cellX = (cell: number) => (cell % S) + 0.5, cellY = (cell: number) => Math.floor(cell / S) + 0.5;
      for (const item of g.lab.decor) {
        const high = item.kind >= 2;
        const pos = labDecorPosition(g.lab, item);
        add(pos.x, pos.y, decorImg[item.kind], DECOR_ART[item.kind]?.scale ?? 0.35, high ? 1 : 0, 0, high ? Math.sin(now * 0.0016 + item.cell) * 0.03 : 0, 0);
      }
      for (const item of g.lab.torches) {
        const side = DIRS[item.side] ?? DIRS[0];
        add(cellX(item.cell) + side[0] * 0.43, cellY(item.cell) + side[1] * 0.43, torchImg, 0.5, 2, 0, 0, 0.35);
      }
      for (const m of g.mobs) {
        const art = MOB_ART[m.kind];
        if (!art) continue;
        const k = m.moving ? Math.min(1, (now - m.t0) / MOB_MS) : 1, phase = now * 0.007 + m.home;
        const lift = art.float ? 0.16 + Math.sin(now * 0.003 + m.home) * 0.06 : m.moving ? Math.abs(Math.sin(phase)) * 0.05 : 0.008 + Math.sin(now * 0.004 + m.home) * 0.008;
        const sway = m.moving ? Math.sin(phase) * 0.05 : Math.sin(now * 0.002 + m.home) * 0.015;
        add(m.x + (m.tx - m.x) * k + 0.5, m.y + (m.ty - m.y) * k + 0.5, mobImg[m.kind], art.scale, 0, lift, sway, 0);
      }
      g.chests.forEach(cell => add(cellX(cell), cellY(cell), chest, 0.5, 0, 0, 0, 0));
      add(cellX(g.lab.exit), cellY(g.lab.exit), portal, 1, 0, 0, 0, 0);
      if (!g.bossDead) add(g.bossX, g.bossY, bossImg, 0.98, 0, 0.004 + Math.sin(now * 0.003) * 0.006, Math.sin(now * 0.0017) * 0.012, 0.3);
      things.sort((l, r) => r.depth - l.depth);
      for (const thing of things) {
        const unit = UNIT / thing.depth, size = Math.min(unit, HERO_PX) * thing.scale, left = thing.sx - size / 2 + thing.sway * size;
        const top = thing.mode === 1 ? hor - unit * TOP * 0.86 : thing.mode === 2 ? hor - unit * 0.42 - size / 2 : hor + unit * BOT - size - thing.lift * unit;
        const near = thing.depth - thing.tol, alpha = Math.min(1, Math.max(0.35, 1.9 - thing.depth / 6));
        const lit = thing.mode === 2 && thing.sx >= 0 && thing.sx < W && (zbuf[Math.floor(thing.sx)] ?? 0) >= near;
        if (lit) {
          const gx = thing.sx, gy = top + size * 0.24, rad = size * (1.7 + 0.22 * Math.sin(now * 0.019 + thing.depth * 5));
          const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, rad);
          glow.addColorStop(0, "rgba(255,180,80,.6)"); glow.addColorStop(0.4, "rgba(255,130,40,.22)"); glow.addColorStop(1, "rgba(255,110,30,0)");
          ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = alpha; ctx.fillStyle = glow;
          ctx.fillRect(gx - rad, gy - rad, rad * 2, rad * 2);
          ctx.globalCompositeOperation = "source-over";
        }
        ctx.globalAlpha = alpha;
        const pic = thing.mode === 2 ? thing.img : bright(thing.img), tw = thing.img.naturalWidth, th = thing.img.naturalHeight;
        for (let x = Math.max(0, Math.floor(left)); x < Math.min(W, left + size); x++) {
          if ((zbuf[x] ?? 0) < near) continue;
          ctx.drawImage(pic, Math.min(tw - 1, Math.floor((x - left) / size * tw)), 0, 1, th, x, top, 1, size);
        }
        if (lit) flame(ctx, thing.sx, top + size * 0.37, size * 0.1, now, thing.sx * 0.05, false);
      }
      ctx.globalAlpha = 1;
    };

    // Radar: only what the hero has already seen, with creatures as violet dots.
    const drawRadar = (g: Game) => {
      const S = g.lab.size, grid = g.grid, seen = g.seen;
      const cells = 15, cs = 5, ox = W - cells * cs - 6, oy = 6, half = (cells - 1) / 2;
      ctx.fillStyle = "rgba(0,6,8,.78)"; ctx.fillRect(ox - 2, oy - 2, cells * cs + 4, cells * cs + 4);
      ctx.strokeStyle = "rgba(190,160,80,.9)"; ctx.lineWidth = 1; ctx.strokeRect(ox - 1.5, oy - 1.5, cells * cs + 3, cells * cs + 3);
      for (let my = 0; my < cells; my++) for (let mx = 0; mx < cells; mx++) {
        const cx = g.x + mx - half, cy = g.y + my - half;
        if (cx < 0 || cy < 0 || cx >= S || cy >= S) continue;
        const i = cy * S + cx;
        if (!seen[i]) continue;
        const v = grid[i] ?? LAB_WALL;
        ctx.fillStyle = i === g.lab.exit ? "#ff5a5a" : g.chests.has(i) ? "#ffd24a" : v === LAB_WALL ? "#1c4a2f" : v === LAB_GATE ? "#c8792a" : g.trail[i] ? "#39483e" : "#8d8676";
        ctx.fillRect(ox + mx * cs, oy + my * cs, cs, cs);
      }
      ctx.fillStyle = "#d86bff";
      for (const m of g.mobs) {
        const mx = m.tx - g.x + half, my = m.ty - g.y + half;
        if (mx >= 0 && my >= 0 && mx < cells && my < cells && seen[m.ty * S + m.tx]) ctx.fillRect(ox + mx * cs + 1, oy + my * cs + 1, cs - 2, cs - 2);
      }
      ctx.save();
      ctx.translate(ox + half * cs + cs / 2, oy + half * cs + cs / 2); ctx.rotate(cam.a);
      ctx.fillStyle = "#ff4040"; ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(3, 3); ctx.lineTo(-3, 3); ctx.closePath(); ctx.fill();
      ctx.restore();
    };

    // Cached world plus everything that stays alive while standing.
    const compose = (now: number) => {
      const g = gameRef.current;
      if (!g) return;
      ctx.drawImage(world, 0, 0);
      drawThings(g, now);
      const raw = g.anim === 0 ? 1 : Math.min(1, (now - g.t0) / g.dur);
      const walking = g.anim === 1, phase = walking ? raw * Math.PI * 2 : 0, swing = Math.sin(phase);
      const flicker = 0.72 + 0.16 * Math.sin(now * 0.021) + 0.12 * Math.sin(now * 0.047 + 1.3);
      ctx.globalAlpha = flicker; ctx.fillStyle = torch; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
      ctx.fillStyle = vignette; ctx.fillRect(0, 0, W, H);
      // Soft moon shafts and drifting leaf silhouettes; the expensive forest stays cached.
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (let n = 0; n < 3; n++) {
        const x = ((n * 137 - cam.a * 45) % (W + 180) + W + 180) % (W + 180) - 90;
        const beam = ctx.createLinearGradient(x, 0, x + 75, H * 0.8);
        beam.addColorStop(0, "rgba(152,192,229,.13)"); beam.addColorStop(1, "rgba(152,192,229,0)");
        ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 18, 0); ctx.lineTo(x + 145, H * 0.8); ctx.lineTo(x + 70, H * 0.8); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      for (let n = 0; n < 7; n++) {
        const x = (n * 71 + now * 0.008) % (W + 20) - 10;
        const y = (n * 59 + now * 0.013) % (H - 80);
        ctx.save(); ctx.translate(x + Math.sin(now * 0.001 + n) * 12, y); ctx.rotate(now * 0.0006 + n);
        ctx.fillStyle = n % 2 ? "rgba(170,137,60,.52)" : "rgba(91,141,75,.48)"; oval(ctx, 0, 0, 3, 1.3); ctx.restore();
      }
      for (let n = 0; n < 12; n++) {
        const fx = (n * 97 + now * 0.004 * (1 + (n % 3))) % (W + 20), fy = 90 + ((n * 53) % 200) + Math.sin(now * 0.0012 + n) * 9;
        ctx.fillStyle = n % 3 === 0 ? "rgba(255,210,120,.7)" : "rgba(150,230,190,.55)";
        ctx.fillRect(fx - 10, fy, 2, 2);
      }
      drawRadar(g);

      // The player's own warrior, bright and front-facing.
      const hero = heroRef.current;
      ctx.fillStyle = "rgba(0,0,0,.5)"; oval(ctx, W / 2, H - 5, 44, 8);
      if (!hero) return;
      const breath = Math.sin(now / 850), lean = g.anim === 2 ? Math.sin(raw * Math.PI) * (g.ta > g.fa ? 0.07 : -0.07) : 0;
      const up = -Math.abs(swing) * 2.5 + breath * 0.9;
      const scale = 208 / 280, src = hero.canvas;
      ctx.save();
      ctx.translate(W / 2 + swing * 2.5, H + 2);
      ctx.rotate(lean + swing * 0.02);
      ctx.scale(scale, scale);
      ctx.translate(-70, -280);
      ctx.drawImage(src, 0, 150, 70, 130, 0, 150 - Math.max(0, swing) * 9, 70, 130);
      ctx.drawImage(src, 70, 150, 70, 130, 70, 150 - Math.max(0, -swing) * 9, 70, 130);
      ctx.drawImage(src, 0, 0, 140, 152, 0, up, 140, 152);
      ctx.restore();
    };

    const schedule = (fast: boolean) => {
      if (!alive || raf || document.hidden) return;
      if (fast) { window.clearTimeout(timer); timer = 0; raf = requestAnimationFrame(tick); }
      else if (!timer) timer = window.setTimeout(() => { timer = 0; if (alive && !raf) raf = requestAnimationFrame(tick); }, IDLE_MS);
    };
    const kick = () => { dirty = true; schedule(true); };
    const tick = (now: number) => {
      raf = 0;
      const g = gameRef.current;
      if (!alive || !g) return;
      const attacker = moveMobs(g, now);
      if (g.anim === 0 && !g.gate) {
        const step = DIRS[g.d] ?? DIRS[0], ahead = (g.y + step[1]) * g.lab.size + g.x + step[0];
        if (g.grid[ahead] === LAB_GATE) { g.gate = { i: ahead, t0: now }; sync("Qədim darvaza cırıltı ilə özü açılır..."); }
      }
      if (dirty || g.anim !== 0 || g.gate) { renderWorld(now); dirty = false; }
      compose(now);
      let msg: string | null = null;
      if (g.anim !== 0 && now - g.t0 >= g.dur) {
        const moved = g.anim === 1;
        g.anim = 0; g.fa = g.ta = g.d * Math.PI / 2; g.fx = g.tx = g.x; g.fy = g.ty = g.y;
        msg = "";
        savePlace(g);
        if (moved) {
          const here = g.y * g.lab.size + g.x, kind = (g.decor[here] ?? 0) - 1;
          g.trail[here] = 1;
          saveTrail(g);
          if (kind >= 0) msg = DECOR_MSG[kind] ?? "";
          else if ((here + g.steps) % 6 === 0) msg = AMBIENT[(here + g.steps) % AMBIENT.length] ?? "";
          const chestNo = g.chestIdx.get(here);
          if (chestNo !== undefined && g.chests.delete(here)) {
            g.found++; msg = "Gizli sandıq tapdınız! Açılır...";
            eventsRef.current.chest(chestNo, here, g.d).then(text => sync(text), (error: unknown) => { g.chests.add(here); g.found--; kick(); sync(errorText(error)); });
          }
          if (here === g.lab.exit && !g.done) {
            g.done = true; g.busy = true; msg = "Çıxış portalına çatdınız! Mükafat hesablanır...";
            eventsRef.current.exit(here, g.d).catch((error: unknown) => { g.done = false; g.busy = false; sync(errorText(error)); });
          }
        }
      }
      if (g.gate && now - g.gate.t0 >= GATE_MS) { g.grid[g.gate.i] = LAB_OPEN; g.gate = null; msg = "Darvaza açıldı. Yol azaddır."; }
      if (msg !== null) {
        dirty = true;
        sync(msg);
        const next = g.queue;
        if (next && g.anim === 0 && !g.gate) { g.queue = null; act(next); }
      }
      if (attacker) startFight(attacker.idx, attacker.kind);
      schedule(dirty || g.anim !== 0 || !!g.gate);
    };
    kickRef.current = kick;
    sync(runRef.current.pos === null ? "Qaranlıq meşənin girişindəsiniz." : "Meşədə yolunuza davam edirsiniz.");
    kick();

    const onKey = (event: KeyboardEvent) => {
      const map: Record<string, Act> = { ArrowUp: "forward", ArrowDown: "back", ArrowLeft: "left", ArrowRight: "right" };
      const kind = map[event.key];
      if (kind) { event.preventDefault(); act(kind); }
    };
    const onShow = () => { if (!document.hidden) kick(); };
    window.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onShow);
    return () => { alive = false; cancelAnimationFrame(raf); window.clearTimeout(timer); window.removeEventListener("keydown", onKey); document.removeEventListener("visibilitychange", onShow); kickRef.current = () => undefined; };
  }, [act, sync, startFight, run.key]);

  const tap = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect(), part = (event.clientX - box.left) / box.width;
    act(part < 0.3 ? "left" : part > 0.7 ? "right" : "forward");
  };

  return <div className="lab-view">
    <div className="lab-stage">
      <canvas ref={canvasRef} width={W} height={H} onPointerDown={tap} aria-label="Meşə labirinti" />
      <div className="lab-keys lab-keys-l">
        <button type="button" className="lab-key lab-key-left" aria-label="Sola dön" onClick={() => act("left")}><img src={directionAsset.url} alt="" width={128} height={128} draggable={false} /></button>
        <button type="button" className="lab-key lab-key-right" aria-label="Sağa dön" onClick={() => act("right")}><img src={directionAsset.url} alt="" width={128} height={128} draggable={false} /></button>
      </div>
      <div className="lab-keys lab-keys-r">
        <button type="button" className="lab-key lab-key-back" aria-label="Geri" onClick={() => act("back")}><img src={directionAsset.url} alt="" width={128} height={128} draggable={false} /></button>
        <button type="button" className="lab-key lab-key-go" aria-label="İrəli" onClick={() => act("forward")}><img src={directionAsset.url} alt="" width={128} height={128} draggable={false} /></button>
      </div>
    </div>
    <div className="lab-hud">
      <span>Addım: {hud?.steps ?? 0}</span>
      <span>Sandıq: {hud?.found ?? 0}/{hud?.total ?? 0}</span>
      <span>{DIR_NAMES[hud?.d ?? 0]} · {hud?.x ?? 0}:{hud?.y ?? 0}</span>
    </div>
    <p className="lab-msg" role="status">{hud?.msg || "\u00a0"}</p>
  </div>;
}
