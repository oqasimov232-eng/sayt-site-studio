import { useCallback, useEffect, useRef, useState } from "react";
import { generateLabyrinth, LAB_GATE, LAB_OPEN, LAB_WALL, type Labyrinth } from "@/lib/labyrinth";
import wallAsset from "@/assets/labyrinth/wall.webp.asset.json";
import gateAsset from "@/assets/labyrinth/gate.webp.asset.json";
import heroAsset from "@/assets/labyrinth/hero.webp.asset.json";

const W = 320, H = 420, HOR = 188, PLANE = 0.66, UNIT = W / (2 * PLANE), TOP = 1.15, BOT = 0.5, BACK = 0.3;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const DIR_NAMES = ["Şimal", "Şərq", "Cənub", "Qərb"] as const;
const FOG = Array.from({ length: 33 }, (_, i) => `rgba(5,14,16,${i / 32})`);
const MOVE_MS = 270, TURN_MS = 210, GATE_MS = 750;

type Act = "forward" | "back" | "left" | "right" | "gate";
type Game = {
  lab: Labyrinth; grid: Uint8Array; seen: Uint8Array; chests: Set<number>;
  x: number; y: number; d: number;
  fx: number; fy: number; fa: number; tx: number; ty: number; ta: number; t0: number; dur: number; anim: 0 | 1 | 2;
  gate: { i: number; t0: number } | null; queue: Act | null; steps: number; found: number; done: boolean;
};
type Hud = { steps: number; found: number; total: number; d: number; x: number; y: number; gate: boolean; done: boolean; msg: string };

function newGame(): Game {
  const lab = generateLabyrinth();
  const x = lab.start % lab.size, y = Math.floor(lab.start / lab.size);
  const d = (lab.grid[lab.start + 1] ?? LAB_WALL) === LAB_WALL ? 2 : 1;
  const a = d * Math.PI / 2;
  return { lab, grid: lab.grid.slice(), seen: new Uint8Array(lab.size * lab.size), chests: new Set(lab.chests), x, y, d, fx: x, fy: y, fa: a, tx: x, ty: y, ta: a, t0: 0, dur: 1, anim: 0, gate: null, queue: null, steps: 0, found: 0, done: false };
}

function sprite(size: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const c = canvas.getContext("2d");
  if (c) draw(c);
  return canvas;
}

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
    glow.addColorStop(0, "rgba(220,255,255,1)"); glow.addColorStop(0.35, "rgba(60,230,220,.85)"); glow.addColorStop(0.7, "rgba(40,120,220,.45)"); glow.addColorStop(1, "rgba(40,120,220,0)");
    c.save(); c.translate(32, 32); c.scale(0.62, 1); c.translate(-32, -32);
    c.fillStyle = glow; c.fillRect(0, 0, 64, 64);
    c.strokeStyle = "rgba(230,255,255,.8)"; c.lineWidth = 2;
    for (let r = 8; r < 28; r += 7) { c.beginPath(); c.arc(32, 32, r, r, r + 4.4); c.stroke(); }
    c.restore();
  });
}

export function LabyrinthView() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const kickRef = useRef<() => void>(() => undefined);
  const [hud, setHud] = useState<Hud | null>(null);

  const sync = useCallback((msg: string) => {
    const g = gameRef.current;
    if (!g) return;
    const step = DIRS[g.d] ?? DIRS[0];
    const ahead = g.grid[(g.y + step[1]) * g.lab.size + g.x + step[0]] ?? LAB_WALL;
    setHud({ steps: g.steps, found: g.found, total: g.lab.chests.length, d: g.d, x: g.x, y: g.y, gate: ahead === LAB_GATE && !g.gate, done: g.done, msg });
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
      sync("Qədim darvaza açılır...");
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

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    gameRef.current = newGame();
    const frame = ctx.createImageData(W, H);
    const pixels = new Uint32Array(frame.data.buffer);
    const zbuf = new Float32Array(W), gateD = new Float32Array(W), gateTx = new Int16Array(W);
    const load = (src: string) => { const img = new Image(); img.onload = () => kickRef.current(); img.src = src; return img; };
    const wallImg = load(wallAsset.url), gateImg = load(gateAsset.url), heroImg = load(heroAsset.url);
    const ready = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0;
    const chest = chestSprite(), portal = portalSprite();
    const vignette = ctx.createRadialGradient(W / 2, H * 0.55, 70, W / 2, H * 0.55, 300);
    vignette.addColorStop(0, "rgba(0,0,0,0)"); vignette.addColorStop(1, "rgba(0,4,6,.82)");
    const torch = ctx.createRadialGradient(W / 2, H - 110, 10, W / 2, H - 110, 190);
    torch.addColorStop(0, "rgba(255,190,110,.20)"); torch.addColorStop(1, "rgba(255,190,110,0)");
    let raf = 0, alive = true;

    const render = (now: number) => {
      const g = gameRef.current;
      if (!g) return;
      const S = g.lab.size, grid = g.grid, seen = g.seen;
      let k = g.anim === 0 ? 1 : Math.min(1, (now - g.t0) / g.dur);
      const raw = k;
      k = k * k * (3 - 2 * k);
      const px = g.fx + (g.tx - g.fx) * k, py = g.fy + (g.ty - g.fy) * k, a = g.fa + (g.ta - g.fa) * k;
      const dirx = Math.sin(a), diry = -Math.cos(a), plx = Math.cos(a) * PLANE, ply = Math.sin(a) * PLANE;
      const bob = g.anim === 1 ? Math.sin(raw * Math.PI * 2) : 0;
      const camx = px + 0.5 - dirx * BACK, camy = py + 0.5 - diry * BACK;
      const hor = HOR + bob * 2.5;
      seen[g.y * S + g.x] = 1;

      // Ground and canopy.
      for (let y = 0; y < H; y++) {
        const below = y > hor, p = Math.max(0.5, below ? y - hor : hor - y);
        const rowDist = UNIT * (below ? BOT : TOP) / p;
        const fog = Math.min(1, rowDist / 7.5), clear = 1 - fog;
        let sx = camx + rowDist * (dirx - plx), sy = camy + rowDist * (diry - ply);
        const stepX = rowDist * 2 * plx / W, stepY = rowDist * 2 * ply / W;
        let o = y * W;
        for (let x = 0; x < W; x++, o++, sx += stepX, sy += stepY) {
          let h = Math.imul(Math.floor(sx * 9), 73856093) ^ Math.imul(Math.floor(sy * 9), 19349663);
          h = (h ^ (h >>> 13)) & 255;
          let r: number, gg: number, b: number;
          if (below) {
            if (h > 178) { r = 30; gg = 54 + (h & 31); b = 30; } else { r = 44 + (h >> 3); gg = 38 + (h >> 3); b = 26 + (h >> 4); }
            r = 5 + r * clear; gg = 14 + gg * clear; b = 16 + b * clear;
          } else {
            let c = Math.imul(Math.floor(sx * 1.7), 83492791) ^ Math.imul(Math.floor(sy * 1.7), 2971215073);
            c = (c ^ (c >>> 11)) & 255;
            if (c > 208) { r = 34 + (h >> 4); gg = 58 + (h >> 4); b = 88 + (h >> 3); } else { r = 8 + (h >> 4); gg = 26 + (h >> 3); b = 18 + (h >> 4); }
            r = 4 + r * clear; gg = 10 + gg * clear; b = 14 + b * clear;
          }
          pixels[o] = 0xff000000 | (b << 16) | (gg << 8) | r;
        }
      }
      ctx.putImageData(frame, 0, 0);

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
        const img = hit === LAB_GATE ? gateImg : wallImg;
        if (ready(img)) ctx.drawImage(img, tex, 0, 1, 256, x, top, 1, height);
        else { ctx.fillStyle = "#12301f"; ctx.fillRect(x, top, 1, height); }
        ctx.fillStyle = FOG[Math.min(30, Math.floor((perp / 8 + (side ? 0.12 : 0)) * 32))] ?? "";
        ctx.fillRect(x, top, 1, height);
      }

      // Opening gate fades and rises.
      if (opening) {
        const t = Math.min(1, (now - opening.t0) / GATE_MS);
        ctx.globalAlpha = 1 - t * 0.9;
        for (let x = 0; x < W; x++) {
          const d = gateD[x] ?? 0;
          if (d <= 0 || !ready(gateImg)) continue;
          const lineH = UNIT / Math.max(0.05, d), height = lineH * (TOP + BOT);
          ctx.drawImage(gateImg, gateTx[x] ?? 0, 0, 1, 256, x, hor - lineH * TOP - t * height * 0.8, 1, height);
        }
        ctx.globalAlpha = 1;
      }

      // Chests and the exit portal.
      const inv = 1 / (plx * diry - dirx * ply);
      const things: { depth: number; sx: number; img: HTMLCanvasElement; scale: number }[] = [];
      const add = (cell: number, img: HTMLCanvasElement, scale: number) => {
        const rx = (cell % S) + 0.5 - camx, ry = Math.floor(cell / S) + 0.5 - camy;
        const depth = inv * (-ply * rx + plx * ry);
        if (depth > 0.2 && depth < 9) things.push({ depth, sx: W / 2 * (1 + inv * (diry * rx - dirx * ry) / depth), img, scale });
      };
      g.chests.forEach(cell => add(cell, chest, 0.55));
      add(g.lab.exit, portal, 1.25);
      things.sort((l, r) => r.depth - l.depth);
      for (const thing of things) {
        const size = UNIT / thing.depth * thing.scale, left = thing.sx - size / 2, top = hor + UNIT * BOT / thing.depth - size;
        ctx.globalAlpha = Math.max(0.08, 1 - thing.depth / 9);
        for (let x = Math.max(0, Math.floor(left)); x < Math.min(W, left + size); x++) {
          if ((zbuf[x] ?? 0) < thing.depth) continue;
          ctx.drawImage(thing.img, Math.min(63, Math.floor((x - left) / size * 64)), 0, 1, 64, x, top, 1, size);
        }
      }
      ctx.globalAlpha = 1;

      // Atmosphere.
      ctx.fillStyle = torch; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = vignette; ctx.fillRect(0, 0, W, H);
      for (let n = 0; n < 16; n++) {
        const fx = (n * 97 + now * 0.004 * (1 + (n % 3)) + a * 180) % (W + 20), fy = 90 + ((n * 53) % 210) + Math.sin(now * 0.0012 + n) * 9;
        ctx.fillStyle = n % 4 === 0 ? "rgba(255,230,140,.75)" : "rgba(120,240,220,.7)";
        ctx.fillRect(((fx % (W + 20)) + W + 20) % (W + 20) - 10, fy, 2, 2);
      }

      // Hero seen from behind.
      const heroH = 208, heroW = heroH * 0.4, lean = g.anim === 2 ? Math.sin(raw * Math.PI) * (g.ta > g.fa ? 0.07 : -0.07) : 0;
      ctx.fillStyle = "rgba(0,0,0,.45)";
      ctx.beginPath(); ctx.ellipse(W / 2, H - 6, 46, 9, 0, 0, Math.PI * 2); ctx.fill();
      if (ready(heroImg)) {
        ctx.save();
        ctx.translate(W / 2 + Math.sin(raw * Math.PI * 2) * (g.anim === 1 ? 3 : 0), H + 2 - Math.abs(bob) * 6);
        ctx.rotate(lean + (g.anim === 1 ? Math.sin(raw * Math.PI * 2) * 0.025 : 0));
        ctx.drawImage(heroImg, -heroW / 2, -heroH, heroW, heroH);
        ctx.restore();
      }

      // Radar: only what the hero has already seen.
      const cells = 15, cs = 5, ox = W - cells * cs - 6, oy = 6, half = (cells - 1) / 2;
      ctx.fillStyle = "rgba(0,6,8,.72)"; ctx.fillRect(ox - 2, oy - 2, cells * cs + 4, cells * cs + 4);
      ctx.strokeStyle = "rgba(190,160,80,.9)"; ctx.lineWidth = 1; ctx.strokeRect(ox - 1.5, oy - 1.5, cells * cs + 3, cells * cs + 3);
      for (let my = 0; my < cells; my++) for (let mx = 0; mx < cells; mx++) {
        const cx = g.x + mx - half, cy = g.y + my - half;
        if (cx < 0 || cy < 0 || cx >= S || cy >= S) continue;
        const i = cy * S + cx;
        if (!seen[i]) continue;
        const v = grid[i] ?? LAB_WALL;
        ctx.fillStyle = i === g.lab.exit ? "#5ff" : g.chests.has(i) ? "#ffd24a" : v === LAB_WALL ? "#1c4a2f" : v === LAB_GATE ? "#c8792a" : "#8d7f5c";
        ctx.fillRect(ox + mx * cs, oy + my * cs, cs, cs);
      }
      ctx.save();
      ctx.translate(ox + half * cs + cs / 2, oy + half * cs + cs / 2); ctx.rotate(a);
      ctx.fillStyle = "#ff4040"; ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(3, 3); ctx.lineTo(-3, 3); ctx.closePath(); ctx.fill();
      ctx.restore();
    };

    const tick = (now: number) => {
      raf = 0;
      const g = gameRef.current;
      if (!alive || !g) return;
      render(now);
      let msg: string | null = null;
      if (g.anim !== 0 && now - g.t0 >= g.dur) {
        const moved = g.anim === 1;
        g.anim = 0; g.fa = g.ta = g.d * Math.PI / 2; g.fx = g.tx = g.x; g.fy = g.ty = g.y;
        msg = "";
        if (moved) {
          const here = g.y * g.lab.size + g.x;
          if (g.chests.delete(here)) { g.found++; msg = "Gizli sandıq tapdınız! (Nümunədir, mükafat verilmir.)"; }
          if (here === g.lab.exit && !g.done) { g.done = true; msg = "Çıxış portalını tapdınız! Labirint keçildi."; }
        }
      }
      if (g.gate && now - g.gate.t0 >= GATE_MS) { g.grid[g.gate.i] = LAB_OPEN; g.gate = null; msg = "Darvaza açıldı. Yol azaddır."; }
      if (msg !== null) {
        sync(msg);
        const next = g.queue;
        g.queue = null;
        if (next && g.anim === 0 && !g.gate) act(next);
      }
      if (g.anim !== 0 || g.gate) kick();
      else if (msg !== null) render(now);
    };
    const kick = () => { if (!raf && alive) raf = requestAnimationFrame(tick); };
    kickRef.current = kick;
    sync("Qaranlıq meşənin girişindəsiniz.");
    kick();

    const onKey = (event: KeyboardEvent) => {
      const map: Record<string, Act> = { ArrowUp: "forward", ArrowDown: "back", ArrowLeft: "left", ArrowRight: "right" };
      const kind = map[event.key];
      if (kind) { event.preventDefault(); act(kind); }
    };
    window.addEventListener("keydown", onKey);
    return () => { alive = false; cancelAnimationFrame(raf); window.removeEventListener("keydown", onKey); kickRef.current = () => undefined; };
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
    {hud?.gate && <button type="button" className="lab-btn lab-gate" onClick={() => act("gate")}>Darvazanı aç</button>}
    <div className="lab-pad">
      <button type="button" className="lab-btn" onClick={() => act("left")}>↶ Sola</button>
      <button type="button" className="lab-btn lab-go" onClick={() => act("forward")}>▲ İrəli</button>
      <button type="button" className="lab-btn" onClick={() => act("right")}>Sağa ↷</button>
      <button type="button" className="lab-btn lab-back" onClick={() => act("back")}>▼ Geri</button>
    </div>
    <button type="button" className="lab-btn lab-restart" onClick={restart}>Yenidən başla</button>
  </div>;
}
