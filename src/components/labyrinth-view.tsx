import { useCallback, useEffect, useRef, useState } from "react";
import { generateLabyrinth, LAB_GATE, LAB_OPEN, LAB_WALL, type Labyrinth } from "@/lib/labyrinth";
import { hasBodyLayer, slotInfo } from "@/lib/items-data";
import type { Layer } from "@/components/character-figure";
import wallAsset from "@/assets/labyrinth/wall.webp.asset.json";
import gateAsset from "@/assets/labyrinth/gate.webp.asset.json";
import baseBody from "@/assets/game-base-body-wide.png.asset.json";

const W = 320, H = 420, HOR = 188, PLANE = 0.66, UNIT = W / (2 * PLANE), TOP = 1.15, BOT = 0.5, BACK = 0.3;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const DIR_NAMES = ["Şimal", "Şərq", "Cənub", "Qərb"] as const;
const FOG = Array.from({ length: 33 }, (_, i) => `rgba(4,8,9,${i / 32})`);
const MOVE_MS = 360, TURN_MS = 280, GATE_MS = 800, IDLE_MS = 90;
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

type Act = "forward" | "back" | "left" | "right" | "gate";
type Game = {
  lab: Labyrinth; grid: Uint8Array; seen: Uint8Array; decor: Uint8Array; chests: Set<number>;
  x: number; y: number; d: number;
  fx: number; fy: number; fa: number; tx: number; ty: number; ta: number; t0: number; dur: number; anim: 0 | 1 | 2;
  gate: { i: number; t0: number } | null; queue: Act | null; steps: number; found: number; done: boolean;
};
type Hud = { steps: number; found: number; total: number; d: number; x: number; y: number; gate: boolean; done: boolean; msg: string };
type Hero = { canvas: HTMLCanvasElement; cape: string; head: string };

function newGame(): Game {
  const lab = generateLabyrinth();
  const x = lab.start % lab.size, y = Math.floor(lab.start / lab.size);
  const d = (lab.grid[lab.start + 1] ?? LAB_WALL) === LAB_WALL ? 2 : 1;
  const a = d * Math.PI / 2;
  const decor = new Uint8Array(lab.size * lab.size);
  for (const item of lab.decor) decor[item.cell] = item.kind + 1;
  return { lab, grid: lab.grid.slice(), seen: new Uint8Array(lab.size * lab.size), decor, chests: new Set(lab.chests), x, y, d, fx: x, fy: y, fa: a, tx: x, ty: y, ta: a, t0: 0, dur: 1, anim: 0, gate: null, queue: null, steps: 0, found: 0, done: false };
}

function sprite(size: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const c = canvas.getContext("2d");
  if (c) draw(c);
  return canvas;
}
const oval = (c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill(); };
const line = (c: CanvasRenderingContext2D, ...p: number[]) => { c.beginPath(); c.moveTo(p[0] ?? 0, p[1] ?? 0); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i] ?? 0, p[i + 1] ?? 0); c.stroke(); };

function chestSprite() {
  return sprite(64, c => {
    const glow = c.createRadialGradient(32, 40, 4, 32, 40, 32);
    glow.addColorStop(0, "rgba(255,214,90,.75)"); glow.addColorStop(1, "rgba(255,214,90,0)");
    c.fillStyle = glow; c.fillRect(0, 0, 64, 64);
    c.fillStyle = "#3b2412"; c.fillRect(12, 34, 40, 24);
    c.fillStyle = "#5a3719"; c.beginPath(); c.moveTo(12, 36); c.quadraticCurveTo(32, 14, 52, 36); c.closePath(); c.fill();
    c.fillStyle = "#d9a520"; c.fillRect(12, 34, 40, 3); c.fillRect(18, 24, 3, 34); c.fillRect(43, 24, 3, 34); c.fillRect(12, 55, 40, 3);
    c.fillStyle = "#ffe27a"; c.fillRect(29, 33, 6, 8);
  });
}
function portalSprite() {
  return sprite(64, c => {
    const glow = c.createRadialGradient(32, 32, 2, 32, 32, 32);
    glow.addColorStop(0, "rgba(255,230,230,1)"); glow.addColorStop(0.35, "rgba(230,60,60,.85)"); glow.addColorStop(0.7, "rgba(120,20,60,.45)"); glow.addColorStop(1, "rgba(120,20,60,0)");
    c.save(); c.translate(32, 32); c.scale(0.62, 1); c.translate(-32, -32);
    c.fillStyle = glow; c.fillRect(0, 0, 64, 64);
    c.strokeStyle = "rgba(255,220,220,.8)"; c.lineWidth = 2;
    for (let r = 8; r < 28; r += 7) { c.beginPath(); c.arc(32, 32, r, r, r + 4.4); c.stroke(); }
    c.restore();
  });
}
function skull(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.fillStyle = "#ddd5bd"; oval(c, x, y, 13 * s, 12 * s); c.fillRect(x - 8 * s, y + 5 * s, 16 * s, 12 * s);
  c.fillStyle = "#15100c"; oval(c, x - 6 * s, y + 1 * s, 3.6 * s, 4.2 * s); oval(c, x + 6 * s, y + 1 * s, 3.6 * s, 4.2 * s);
  c.beginPath(); c.moveTo(x, y + 5 * s); c.lineTo(x - 2.2 * s, y + 10 * s); c.lineTo(x + 2.2 * s, y + 10 * s); c.fill();
  c.strokeStyle = "#15100c"; c.lineWidth = Math.max(0.8, s);
  for (let t = -5; t <= 5; t += 3.3) line(c, x + t * s, y + 12 * s, x + t * s, y + 17 * s);
}
function decorSprites() {
  const shadow = (c: CanvasRenderingContext2D) => { c.fillStyle = "rgba(0,0,0,.55)"; oval(c, 32, 60, 20, 3.5); };
  return [
    sprite(64, c => { shadow(c); skull(c, 32, 42, 1); }),
    sprite(64, c => {
      shadow(c);
      c.strokeStyle = "#cfc7ae"; c.lineCap = "round"; c.lineWidth = 4;
      line(c, 8, 58, 50, 46); line(c, 12, 45, 54, 58);
      c.lineWidth = 2;
      for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(24, 50, 5 + i * 3.4, Math.PI, Math.PI * 2); c.stroke(); }
      line(c, 24, 34, 24, 52);
      skull(c, 46, 40, 0.55);
    }),
    sprite(64, c => {
      c.strokeStyle = "rgba(225,232,238,.62)"; c.lineWidth = 1;
      const spokes = 14, pts: number[][] = [];
      for (let i = 0; i < spokes; i++) {
        const a = i / spokes * Math.PI * 2 + 0.2, r = 30 + (i % 3) * 2;
        pts.push([Math.cos(a), Math.sin(a)]);
        line(c, 32, 30, 32 + Math.cos(a) * r, 30 + Math.sin(a) * r);
      }
      for (let r = 6; r < 32; r += 6) {
        c.beginPath();
        pts.forEach((p, i) => {
          const q = pts[(i + 1) % spokes] ?? p, x = 32 + (p[0] ?? 0) * r, y = 30 + (p[1] ?? 0) * r;
          if (i === 0) c.moveTo(x, y);
          c.quadraticCurveTo(32 + ((p[0] ?? 0) + (q[0] ?? 0)) * r * 0.42, 30 + ((p[1] ?? 0) + (q[1] ?? 0)) * r * 0.42, 32 + (q[0] ?? 0) * r, 30 + (q[1] ?? 0) * r);
        });
        c.stroke();
      }
    }),
    sprite(64, c => {
      c.strokeStyle = "rgba(225,232,238,.6)"; c.lineWidth = 1; line(c, 32, 0, 32, 36);
      c.strokeStyle = "#07070a"; c.lineWidth = 1.8; c.lineCap = "round";
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) line(c, 32 + s * 5, 41 + i * 2, 32 + s * (14 + i), 33 + i * 5, 32 + s * (18 + i), 44 + i * 5);
      c.fillStyle = "#101016"; oval(c, 32, 46, 7.5, 9); oval(c, 32, 36, 4.5, 4.2);
      c.fillStyle = "#c01818"; c.beginPath(); c.moveTo(29, 43); c.lineTo(35, 43); c.lineTo(29, 51); c.lineTo(35, 51); c.fill();
      c.fillStyle = "#ff3030"; c.fillRect(30, 34, 1.6, 1.6); c.fillRect(32.6, 34, 1.6, 1.6);
    }),
  ];
}
/** Texture copy with lifted brightness so trunks stay readable in the dark. */
function lit(img: HTMLImageElement) {
  return sprite(256, c => { c.drawImage(img, 0, 0, 256, 256); c.globalCompositeOperation = "lighter"; c.globalAlpha = 0.5; c.drawImage(img, 0, 0, 256, 256); });
}
function tone(img: HTMLImageElement, mul: number) {
  const c = document.createElement("canvas").getContext("2d");
  if (!c) return null;
  try {
    c.canvas.width = 16; c.canvas.height = 16;
    c.drawImage(img, 0, 0, 16, 16);
    const d = c.getImageData(0, 0, 16, 16).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) if ((d[i + 3] ?? 0) > 128) { r += d[i] ?? 0; g += d[i + 1] ?? 0; b += d[i + 2] ?? 0; n++; }
    return n ? `rgb(${Math.round(r / n * mul)},${Math.round(g / n * mul)},${Math.round(b / n * mul)})` : null;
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
      c.globalCompositeOperation = "source-atop"; c.fillStyle = "rgba(74,52,40,.4)"; c.fillRect(0, 0, 140, 280);
    } catch { /* keep the plain picture */ }
  });
}

export function LabyrinthView({ layers }: { layers: Layer[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const heroRef = useRef<Hero | null>(null);
  const kickRef = useRef<() => void>(() => undefined);
  const layersRef = useRef(layers);
  layersRef.current = layers;
  const layerKey = layers.map(l => l.key).join(",");
  const [hud, setHud] = useState<Hud | null>(null);

  const sync = useCallback((msg: string) => {
    const g = gameRef.current;
    if (!g) return;
    const step = DIRS[g.d] ?? DIRS[0];
    const ahead = g.grid[(g.y + step[1]) * g.lab.size + g.x + step[0]] ?? LAB_WALL;
    setHud({ steps: g.steps, found: g.found, total: g.lab.chests.length, d: g.d, x: g.x, y: g.y, gate: ahead === LAB_GATE && !g.gate, done: g.done, msg: msg || (ahead === LAB_GATE && !g.gate ? "Qarşıda qədim darvaza var." : "") });
  }, []);

  const act = useCallback((kind: Act) => {
    const g = gameRef.current;
    if (!g) return;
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
    const nx = g.x + step[0], ny = g.y + step[1], cell = g.grid[ny * g.lab.size + nx] ?? LAB_WALL;
    if (kind === "gate") {
      if (cell !== LAB_GATE) return;
      g.gate = { i: ny * g.lab.size + nx, t0: now };
      sync("Qədim darvaza cırıltı ilə açılır...");
      kickRef.current();
      return;
    }
    if (cell === LAB_WALL) { sync("Qarşıda keçilməz meşədir."); return; }
    if (cell === LAB_GATE) { sync("Darvaza bağlıdır. «Darvazanı aç» düyməsini basın."); return; }
    g.fx = g.x; g.fy = g.y; g.tx = nx; g.ty = ny; g.fa = g.ta = g.d * Math.PI / 2;
    g.x = nx; g.y = ny; g.steps++;
    g.t0 = now; g.dur = MOVE_MS; g.anim = 1;
    kickRef.current();
  }, [sync]);

  const restart = useCallback(() => {
    gameRef.current = newGame();
    sync("Qaranlıq meşənin girişindəsiniz.");
    kickRef.current();
  }, [sync]);

  // The player's own equipped figure, mirrored so it is seen from behind.
  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 140; canvas.height = 280;
    const c = canvas.getContext("2d");
    if (!c) return;
    const hero: Hero = { canvas, cape: "#4a1616", head: "#2a1a10" };
    heroRef.current = hero;
    let alive = true, body: HTMLCanvasElement | null = null;
    const image = (src: string) => { const img = new Image(); img.src = src; return img; };
    const parts = [
      { slot: "", z: 0, x: 0, y: 0, scale: 100, img: image(baseBody.url) },
      ...layersRef.current.filter(l => l.layer_url && hasBodyLayer(l.slot)).map(l => ({ slot: l.slot, z: slotInfo(l.slot).z, x: l.layer_x, y: l.layer_y, scale: l.layer_scale, img: image(l.layer_url) })),
    ].sort((l, r) => l.z - r.z);
    const paint = () => {
      if (!alive) return;
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 140, 280); c.setTransform(-1, 0, 0, 1, 140, 0);
      for (const part of parts) {
        if (!ready(part.img)) continue;
        const w = 140 * part.scale / 100, h = w * part.img.naturalHeight / part.img.naturalWidth;
        if (part.z === 0) c.drawImage(body ??= cutout(part.img), 0, 0);
        else c.drawImage(part.img, part.x, part.y, w, h);
        if (part.slot === "armor") hero.cape = tone(part.img, 0.55) ?? hero.cape;
        if (part.slot === "helmet") hero.head = tone(part.img, 0.7) ?? hero.head;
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
    gameRef.current = newGame();
    const frame = wctx.createImageData(W, H);
    const pixels = new Uint32Array(frame.data.buffer);
    const zbuf = new Float32Array(W), gateD = new Float32Array(W), gateTx = new Int16Array(W);
    const load = (src: string) => { const img = new Image(); img.onload = () => kickRef.current(); img.src = src; return img; };
    const wallImg = load(wallAsset.url), gateImg = load(gateAsset.url);
    let wallLit: HTMLCanvasElement | null = null, gateLit: HTMLCanvasElement | null = null;
    const chest = chestSprite(), portal = portalSprite(), decorImg = decorSprites();
    const vignette = ctx.createRadialGradient(W / 2, H * 0.55, 90, W / 2, H * 0.55, 300);
    vignette.addColorStop(0, "rgba(0,0,0,0)"); vignette.addColorStop(0.55, "rgba(0,2,3,.45)"); vignette.addColorStop(1, "rgba(0,2,3,.95)");
    const torch = ctx.createRadialGradient(W / 2, H - 120, 10, W / 2, H - 120, 210);
    torch.addColorStop(0, "rgba(255,170,80,.34)"); torch.addColorStop(1, "rgba(255,170,80,0)");
    let raf = 0, timer = 0, alive = true, dirty = true;

    const renderWorld = (now: number) => {
      const g = gameRef.current;
      if (!g) return;
      if (!wallLit && ready(wallImg)) wallLit = lit(wallImg);
      if (!gateLit && ready(gateImg)) gateLit = lit(gateImg);
      const S = g.lab.size, grid = g.grid, seen = g.seen, decor = g.decor;
      let k = g.anim === 0 ? 1 : Math.min(1, (now - g.t0) / g.dur);
      const raw = k;
      k = k * k * (3 - 2 * k);
      const px = g.fx + (g.tx - g.fx) * k, py = g.fy + (g.ty - g.fy) * k, a = g.fa + (g.ta - g.fa) * k;
      const dirx = Math.sin(a), diry = -Math.cos(a), plx = Math.cos(a) * PLANE, ply = Math.sin(a) * PLANE;
      const bob = g.anim === 1 ? Math.sin(raw * Math.PI * 2) : 0;
      const camx = px + 0.5 - dirx * BACK, camy = py + 0.5 - diry * BACK;
      const hor = HOR + bob * 2.5;
      seen[g.y * S + g.x] = 1;

      // Stone path and dark canopy.
      for (let y = 0; y < H; y++) {
        const below = y > hor, p = Math.max(0.5, below ? y - hor : hor - y);
        const rowDist = UNIT * (below ? BOT : TOP) / p;
        const clear = 1 - Math.min(1, rowDist / 10);
        let sx = camx + rowDist * (dirx - plx), sy = camy + rowDist * (diry - ply);
        const stepX = rowDist * 2 * plx / W, stepY = rowDist * 2 * ply / W;
        let o = y * W;
        for (let x = 0; x < W; x++, o++, sx += stepX, sy += stepY) {
          let h = Math.imul(Math.floor(sx * 11), 73856093) ^ Math.imul(Math.floor(sy * 11), 19349663);
          h = (h ^ (h >>> 13)) & 255;
          let r: number, gg: number, b: number;
          if (below) {
            const cx = Math.floor(sx), cy = Math.floor(sy), u = sx * 2, v = sy * 2, iu = Math.floor(u), iv = Math.floor(v);
            const fu = u - iu, fv = v - iv, ex = sx - cx - 0.5, ey = sy - cy - 0.5;
            if (cx >= 0 && cy >= 0 && cx < S && cy < S && decor[cy * S + cx] === 5 && ex * ex + ey * ey < 0.07 + (h & 31) / 500) { r = 96 + (h >> 3); gg = 6; b = 10; }
            else if (fu < 0.07 || fv < 0.07) { r = 20; gg = 18; b = 15; }
            else if (h > 238) { r = 38; gg = 66; b = 30; }
            else {
              let t = Math.imul(iu, 83492791) ^ Math.imul(iv, 2971215073);
              t = (t ^ (t >>> 9)) & 31;
              r = 70 + t + (h >> 4); gg = 64 + t + (h >> 4); b = 52 + t + (h >> 5);
            }
            r = 4 + r * clear; gg = 8 + gg * clear; b = 9 + b * clear;
          } else {
            let c = Math.imul(Math.floor(sx * 1.7), 83492791) ^ Math.imul(Math.floor(sy * 1.7), 2971215073);
            c = (c ^ (c >>> 11)) & 255;
            if (c > 222) { r = 30 + (h >> 4); gg = 40 + (h >> 4); b = 62 + (h >> 3); } else { r = 6 + (h >> 4); gg = 16 + (h >> 4); b = 12 + (h >> 4); }
            r = 3 + r * clear; gg = 6 + gg * clear; b = 8 + b * clear;
          }
          pixels[o] = 0xff000000 | (b << 16) | (gg << 8) | r;
        }
      }
      wctx.putImageData(frame, 0, 0);

      // Forest walls and gates.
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
        const lineH = UNIT / perp, top = hor - lineH * TOP, height = lineH * (TOP + BOT);
        const img = hit === LAB_GATE ? gateLit : wallLit;
        if (img) wctx.drawImage(img, tex, 0, 1, 256, x, top, 1, height);
        else { wctx.fillStyle = "#12301f"; wctx.fillRect(x, top, 1, height); }
        const seam = hit === LAB_WALL && (tex < 5 || tex > 250) ? 0.3 : 0;
        wctx.fillStyle = FOG[Math.min(31, Math.floor((perp / 11 + (side ? 0.14 : 0) + seam) * 32))] ?? "";
        wctx.fillRect(x, top, 1, height);
      }

      // Opening gate fades and rises.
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

      // Chests, bones, cobwebs, spiders and the exit portal.
      const inv = 1 / (plx * diry - dirx * ply);
      const things: { depth: number; sx: number; img: HTMLCanvasElement; scale: number; high: boolean }[] = [];
      const add = (wxp: number, wyp: number, img: HTMLCanvasElement, scale: number, high: boolean) => {
        const rx = wxp - camx, ry = wyp - camy;
        const depth = inv * (-ply * rx + plx * ry);
        if (depth > 0.2 && depth < 9) things.push({ depth, sx: W / 2 * (1 + inv * (diry * rx - dirx * ry) / depth), img, scale, high });
      };
      const cellX = (cell: number) => (cell % S) + 0.5, cellY = (cell: number) => Math.floor(cell / S) + 0.5;
      for (const item of g.lab.decor) {
        const img = decorImg[item.kind];
        if (!img) continue;
        const high = item.kind >= 2, shift = high ? 0 : ((item.cell * 7) % 5 - 2) * 0.1;
        add(cellX(item.cell) + shift, cellY(item.cell) - shift, img, item.kind === 3 ? 0.7 : high ? 1.05 : 0.5, high);
      }
      g.chests.forEach(cell => add(cellX(cell), cellY(cell), chest, 0.55, false));
      add(cellX(g.lab.exit), cellY(g.lab.exit), portal, 1.25, false);
      things.sort((l, r) => r.depth - l.depth);
      for (const thing of things) {
        const size = UNIT / thing.depth * thing.scale, left = thing.sx - size / 2;
        const top = thing.high ? hor - UNIT * TOP / thing.depth * 0.86 : hor + UNIT * BOT / thing.depth - size;
        wctx.globalAlpha = Math.max(0.08, 1 - thing.depth / 9);
        for (let x = Math.max(0, Math.floor(left)); x < Math.min(W, left + size); x++) {
          if ((zbuf[x] ?? 0) < thing.depth) continue;
          wctx.drawImage(thing.img, Math.min(63, Math.floor((x - left) / size * 64)), 0, 1, 64, x, top, 1, size);
        }
      }
      wctx.globalAlpha = 1;

      // Radar: only what the hero has already seen.
      const cells = 15, cs = 5, ox = W - cells * cs - 6, oy = 6, half = (cells - 1) / 2;
      wctx.fillStyle = "rgba(0,6,8,.78)"; wctx.fillRect(ox - 2, oy - 2, cells * cs + 4, cells * cs + 4);
      wctx.strokeStyle = "rgba(190,160,80,.9)"; wctx.lineWidth = 1; wctx.strokeRect(ox - 1.5, oy - 1.5, cells * cs + 3, cells * cs + 3);
      for (let my = 0; my < cells; my++) for (let mx = 0; mx < cells; mx++) {
        const cx = g.x + mx - half, cy = g.y + my - half;
        if (cx < 0 || cy < 0 || cx >= S || cy >= S) continue;
        const i = cy * S + cx;
        if (!seen[i]) continue;
        const v = grid[i] ?? LAB_WALL;
        wctx.fillStyle = i === g.lab.exit ? "#ff5a5a" : g.chests.has(i) ? "#ffd24a" : v === LAB_WALL ? "#1c4a2f" : v === LAB_GATE ? "#c8792a" : "#8d8676";
        wctx.fillRect(ox + mx * cs, oy + my * cs, cs, cs);
      }
      wctx.save();
      wctx.translate(ox + half * cs + cs / 2, oy + half * cs + cs / 2); wctx.rotate(a);
      wctx.fillStyle = "#ff4040"; wctx.beginPath(); wctx.moveTo(0, -4); wctx.lineTo(3, 3); wctx.lineTo(-3, 3); wctx.closePath(); wctx.fill();
      wctx.restore();
    };

    // Cached world plus the parts that stay alive while standing: torch, fireflies and the hero.
    const compose = (now: number) => {
      const g = gameRef.current;
      if (!g) return;
      ctx.drawImage(world, 0, 0);
      const raw = g.anim === 0 ? 1 : Math.min(1, (now - g.t0) / g.dur);
      const walking = g.anim === 1, phase = walking ? raw * Math.PI * 2 : 0, swing = Math.sin(phase);
      const flicker = 0.72 + 0.16 * Math.sin(now * 0.021) + 0.12 * Math.sin(now * 0.047 + 1.3);
      ctx.globalAlpha = flicker; ctx.fillStyle = torch; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
      ctx.fillStyle = vignette; ctx.fillRect(0, 0, W, H);
      for (let n = 0; n < 9; n++) {
        const fx = (n * 97 + now * 0.004 * (1 + (n % 3))) % (W + 20), fy = 90 + ((n * 53) % 200) + Math.sin(now * 0.0012 + n) * 9;
        ctx.fillStyle = n % 3 === 0 ? "rgba(255,210,120,.6)" : "rgba(150,230,190,.45)";
        ctx.fillRect(fx - 10, fy, 2, 2);
      }

      // Hand torch in the corner.
      const tx = 30, ty = H - 96;
      ctx.fillStyle = "#3a2413"; ctx.fillRect(tx - 3, ty, 6, 96);
      ctx.fillStyle = "#1c120a"; ctx.fillRect(tx - 5, ty - 4, 10, 10);
      const flame = ["rgba(255,90,20,.9)", "rgba(255,170,40,.95)", "rgba(255,240,170,.95)"] as const;
      flame.forEach((color, i) => {
        const hgt = (26 - i * 7) * (0.8 + 0.25 * Math.sin(now * 0.024 + i * 2.1)), wid = 9 - i * 2.5;
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.moveTo(tx - wid, ty - 2); ctx.quadraticCurveTo(tx - wid, ty - hgt * 0.6, tx + Math.sin(now * 0.017 + i) * 3, ty - hgt); ctx.quadraticCurveTo(tx + wid, ty - hgt * 0.6, tx + wid, ty - 2); ctx.fill();
      });

      // The player's own warrior walking away from the camera.
      const hero = heroRef.current;
      ctx.fillStyle = "rgba(0,0,0,.5)"; oval(ctx, W / 2, H - 5, 44, 8);
      if (!hero) return;
      const breath = Math.sin(now / 850), lean = g.anim === 2 ? Math.sin(raw * Math.PI) * (g.ta > g.fa ? 0.07 : -0.07) : 0;
      const up = -Math.abs(swing) * 2.5 + breath * 0.9, sway = swing * 5 + Math.sin(now / 700) * 1.6;
      const scale = 208 / 280, src = hero.canvas;
      ctx.save();
      ctx.translate(W / 2 + swing * 2.5, H + 2);
      ctx.rotate(lean + swing * 0.02);
      ctx.scale(scale, scale);
      ctx.translate(-70, -280);
      ctx.drawImage(src, 0, 150, 70, 130, 0, 150 - Math.max(0, swing) * 9, 70, 130);
      ctx.drawImage(src, 70, 150, 70, 130, 70, 150 - Math.max(0, -swing) * 9, 70, 130);
      ctx.drawImage(src, 0, 0, 140, 152, 0, up, 140, 152);
      const cape = ctx.createLinearGradient(0, 56, 0, 190);
      cape.addColorStop(0, hero.cape); cape.addColorStop(1, "rgba(8,6,6,.96)");
      ctx.fillStyle = cape;
      ctx.beginPath();
      ctx.moveTo(47, 57 + up); ctx.quadraticCurveTo(70, 50 + up, 93, 57 + up);
      ctx.quadraticCurveTo(102 + sway * 0.4, 120, 104 + sway, 180);
      ctx.quadraticCurveTo(88 + sway, 190, 70 + sway, 183); ctx.quadraticCurveTo(52 + sway, 176, 36 + sway, 182);
      ctx.quadraticCurveTo(38 + sway * 0.4, 120, 47, 57 + up);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 1.5;
      for (const fold of [-0.55, 0, 0.55]) { ctx.beginPath(); ctx.moveTo(70 + fold * 30, 64 + up); ctx.quadraticCurveTo(70 + fold * 44 + sway * 0.5, 125, 70 + fold * 50 + sway, 180); ctx.stroke(); }
      ctx.fillStyle = hero.head; oval(ctx, 70, 33 + up, 14.5, 19);
      ctx.fillStyle = "rgba(0,0,0,.28)"; oval(ctx, 73, 37 + up, 9, 13);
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
      if (dirty || g.anim !== 0 || g.gate) { renderWorld(now); dirty = false; }
      compose(now);
      let msg: string | null = null;
      if (g.anim !== 0 && now - g.t0 >= g.dur) {
        const moved = g.anim === 1;
        g.anim = 0; g.fa = g.ta = g.d * Math.PI / 2; g.fx = g.tx = g.x; g.fy = g.ty = g.y;
        msg = "";
        if (moved) {
          const here = g.y * g.lab.size + g.x, kind = (g.decor[here] ?? 0) - 1;
          if (kind >= 0) msg = DECOR_MSG[kind] ?? "";
          else if ((here + g.steps) % 6 === 0) msg = AMBIENT[(here + g.steps) % AMBIENT.length] ?? "";
          if (g.chests.delete(here)) { g.found++; msg = "Gizli sandıq tapdınız! (Nümunədir, mükafat verilmir.)"; }
          if (here === g.lab.exit && !g.done) { g.done = true; msg = `Çıxış portalını tapdınız! Labirint ${g.steps} addıma keçildi.`; }
        }
      }
      if (g.gate && now - g.gate.t0 >= GATE_MS) { g.grid[g.gate.i] = LAB_OPEN; g.gate = null; msg = "Darvaza açıldı. Yol azaddır."; }
      if (msg !== null) {
        dirty = true;
        sync(msg);
        const next = g.queue;
        g.queue = null;
        if (next && g.anim === 0 && !g.gate) act(next);
      }
      schedule(dirty || g.anim !== 0 || !!g.gate);
    };
    kickRef.current = kick;
    sync("Qaranlıq meşənin girişindəsiniz.");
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
  }, [act, sync]);

  const tap = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect(), part = (event.clientX - box.left) / box.width;
    act(part < 0.3 ? "left" : part > 0.7 ? "right" : "forward");
  };

  return <div className="lab-view">
    <canvas ref={canvasRef} width={W} height={H} onPointerDown={tap} aria-label="Meşə labirinti" />
    <div className="lab-hud">
      <span>Addım: {hud?.steps ?? 0}</span>
      <span>Sandıq: {hud?.found ?? 0}/{hud?.total ?? 0}</span>
      <span>{DIR_NAMES[hud?.d ?? 0]} · {hud?.x ?? 0}:{hud?.y ?? 0}</span>
    </div>
    <p className="lab-msg">{hud?.msg || "\u00a0"}</p>
    <div className="lab-pad">
      <button type="button" className="lab-btn" onClick={() => act("left")}>↶ Sola</button>
      <button type="button" className="lab-btn lab-go" onClick={() => act("forward")}>▲ İrəli</button>
      <button type="button" className="lab-btn" onClick={() => act("right")}>Sağa ↷</button>
      <button type="button" className="lab-btn lab-gate" disabled={!hud?.gate} onClick={() => act("gate")}>Darvazanı aç</button>
      <button type="button" className="lab-btn" onClick={() => act("back")}>▼ Geri</button>
      <button type="button" className="lab-btn lab-restart" onClick={restart}>Yenidən başla</button>
    </div>
  </div>;
}
