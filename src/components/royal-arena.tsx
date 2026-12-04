import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { arenaDeploy, arenaFinish, arenaJoin, arenaLeave, arenaState } from "@/lib/arena.functions";
import { arenaBacks, arenaBuildings, arenaCards, arenaField } from "@/lib/arena-assets";
import { CARD_IDS, CARDS, MATCH_MS, TICK, createArena, dropSpot, manaAt, simulate, sortDeploys, type ArenaState, type CardId, type Deploy, type Side } from "@/lib/arena-sim";

type Phase = "lobby" | "waiting" | "play" | "result";
type Game = { match: string | null; live: boolean; side: Side; names: [string, string]; deploys: Deploy[]; sim: ArenaState; offset: number; lastId: number; localId: number; botAt: number; botCard: CardId; result: Side | 2 | null; busy: boolean; polling: boolean };
const freshGame = (): Game => ({ match: null, live: false, side: 0, names: ["Siz", "Rəqib"], deploys: [], sim: createArena(), offset: -Infinity, lastId: 0, localId: 0, botAt: 2500, botCard: "knight", result: null, busy: false, polling: false });
const randomCard = () => CARD_IDS[Math.floor(Math.random() * CARD_IDS.length)] ?? "knight";
const shuffled = () => { const list = [...CARD_IDS]; for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const a = list[i]!; list[i] = list[j]!; list[j] = a; } return list; };

export function RoyalArena() {
  const join = useServerFn(arenaJoin), readState = useServerFn(arenaState), sendCard = useServerFn(arenaDeploy), finish = useServerFn(arenaFinish), leave = useServerFn(arenaLeave);
  const [phase, setPhase] = useState<Phase>("lobby");
  const [, setFrame] = useState(0);
  const [queue, setQueue] = useState<CardId[]>(CARD_IDS);
  const [selected, setSelected] = useState<CardId | null>(null);
  const [notice, setNotice] = useState("");
  const game = useRef<Game>(freshGame());
  const fieldRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ card: CardId; sx: number; sy: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const [ghost, setGhost] = useState<{ card: CardId; x: number; y: number } | null>(null);
  const phaseRef = useRef<Phase>("lobby");
  phaseRef.current = phase;
  const elapsed = () => performance.now() + game.current.offset;

  const begin = (live: boolean) => { game.current = { ...freshGame(), live }; setQueue(shuffled()); setSelected(null); setNotice(""); };
  const startBot = () => { begin(false); game.current.offset = -performance.now() - 3000; game.current.names = ["Siz", "Məşq rəqibi"]; setPhase("play"); };
  const startLive = async () => {
    begin(true);
    try { game.current.match = await join(); setPhase("waiting"); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Arena açılmadı."); }
  };
  const quit = () => {
    const g = game.current;
    if (g.live && g.match) void leave({ data: { match: g.match } }).catch(() => undefined);
    if (phaseRef.current === "play" && g.result === null) { g.result = g.side === 0 ? 1 : 0; setPhase("result"); } else setPhase("lobby");
  };

  // Live matches: read the opponent's cards and keep the shared clock in step.
  useEffect(() => {
    if (!game.current.live || (phase !== "waiting" && phase !== "play")) return;
    const poll = async () => {
      const g = game.current;
      if (g.polling || !g.match) return;
      g.polling = true;
      try {
        const snap = await readState({ data: { match: g.match, after: g.lastId } });
        if (game.current !== g) return;
        if (snap.status === "gone") { setNotice("Otaq bağlandı."); setPhase("lobby"); return; }
        g.side = snap.side ?? 0;
        g.names = [snap.names?.[0] ?? "Oyunçu", snap.names?.[1] ?? "Rəqib"];
        if (typeof snap.elapsed === "number") g.offset = Math.max(g.offset, snap.elapsed - performance.now());
        const added = (snap.deploys ?? []).filter((d) => !g.deploys.some((old) => old.id === d.id));
        if (added.length) g.deploys = sortDeploys([...g.deploys, ...added]);
        for (const d of snap.deploys ?? []) g.lastId = Math.max(g.lastId, d.id);
        if (snap.status === "active" && phaseRef.current === "waiting") setPhase("play");
        if (snap.status === "finished" && g.result === null) { g.result = snap.winner ?? 2; setPhase("result"); }
      } catch { /* a missed read is repeated by the next one */ } finally { g.polling = false; }
    };
    void poll();
    const timer = setInterval(poll, phase === "waiting" ? 2000 : 1000);
    return () => clearInterval(timer);
  }, [phase, readState]);

  useEffect(() => {
    if (phase !== "play") return;
    const timer = setInterval(() => {
      const g = game.current, now = elapsed();
      if (now >= 0 && Number.isFinite(now)) {
        g.sim = simulate(g.deploys, Math.floor(now / TICK), g.sim);
        if (!g.live && now >= g.botAt) {
          const spends = g.deploys.filter((d) => d.side === 1).map((d) => ({ spent: d.spent ?? d.at, card: d.card })).sort((a, b) => a.spent - b.spent);
          if (manaAt(spends, now) >= CARDS[g.botCard].cost * 1000) {
            const threat = g.sim.units.filter((u) => u.side === 0 && u.y < 500).sort((a, b) => a.y - b.y)[0];
            const lane = threat ? threat.lane : Math.random() < 0.5 ? 0 : 1;
            g.deploys = sortDeploys([...g.deploys, { id: ++g.localId, side: 1, card: g.botCard, lane, at: Math.round(now) + 1000, spent: Math.round(now) }]);
            g.botCard = randomCard(); g.botAt = now + 1500 + Math.random() * 2500;
          } else g.botAt = now + 500;
        }
        if (g.sim.winner !== null && g.result === null) {
          g.result = g.sim.winner;
          if (g.live && g.match) void finish({ data: { match: g.match, winner: g.sim.winner } }).catch(() => undefined);
          setPhase("result");
        }
      }
      setFrame((n) => n + 1);
    }, TICK);
    return () => clearInterval(timer);
  }, [phase, finish]);

  // Leaving the page while still waiting frees the room; a started battle stays resumable.
  useEffect(() => () => { const g = game.current; if (g.live && g.match && phaseRef.current === "waiting") void leave({ data: { match: g.match } }).catch(() => undefined); }, [leave]);

  const g = game.current;
  const now = phase === "play" || phase === "result" ? elapsed() : 0;
  const mySpends = g.deploys.filter((d) => d.side === g.side).map((d) => ({ spent: d.spent ?? d.at - 1000, card: d.card })).sort((a, b) => a.spent - b.spent);
  const mana = phase === "play" && now > 0 ? manaAt(mySpends, now) : 5000;
  const hand = queue.slice(0, 4), next = queue[4];

  // `px`/`py` are the dropped point as the player sees it (0..1000, own side at the bottom).
  const play = async (card: CardId, px: number, py: number) => {
    if (phase !== "play" || now < 0 || g.busy) return;
    if (mana < CARDS[card].cost * 1000) { setNotice("Enerji çatmır."); return; }
    const spot = g.side === 0 ? dropSpot(0, card, px, py) : dropSpot(1, card, 1000 - px, 1000 - py);
    if (!spot) { setNotice("Döyüşçünü yalnız öz ərazinizə buraxa bilərsiniz."); return; }
    const { lane, x, y } = spot;
    setSelected(null); setNotice("");
    setQueue((q) => [...q.filter((c) => c !== card), card]);
    if (!g.live) { g.deploys = sortDeploys([...g.deploys, { id: ++g.localId, side: 0, card, lane, x, y, at: Math.round(now) + 1000, spent: Math.round(now) }]); return; }
    if (!g.match) return;
    g.busy = true;
    try {
      const d = await sendCard({ data: { match: g.match, card, lane, x, y } });
      if (game.current === g && !g.deploys.some((old) => old.id === d.id)) g.deploys = sortDeploys([...g.deploys, d]);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Kart göndərilmədi."); } finally { g.busy = false; }
  };

  const fieldPoint = (cx: number, cy: number) => {
    const r = fieldRef.current?.getBoundingClientRect();
    if (!r || cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null;
    return { px: ((cx - r.left) / r.width) * 1000, py: ((cy - r.top) / r.height) * 1000 };
  };
  const cardDown = (card: CardId, e: ReactPointerEvent<HTMLButtonElement>) => {
    if (phase !== "play") return;
    dragged.current = false;
    drag.current = { card, sx: e.clientX, sy: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const cardMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.abs(e.clientX - d.sx) + Math.abs(e.clientY - d.sy) < 8) return;
    if (!d.moved) { d.moved = true; dragged.current = true; setNotice(""); setSelected(d.card); }
    setGhost({ card: d.card, x: e.clientX, y: e.clientY });
  };
  const cardUp = (e: ReactPointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const d = drag.current;
    drag.current = null;
    setGhost(null);
    if (!d?.moved) return;
    const p = cancelled ? null : fieldPoint(e.clientX, e.clientY);
    if (p) void play(d.card, p.px, p.py); else setSelected(null);
  };

  if (phase === "lobby" || phase === "waiting") return <div className="arena-lobby">
    <div><b>Royal Castle</b></div>
    {phase === "lobby" ? <>
      <div>Rəqibin Şah Qalasını dağıt. Hər tərəfdə 2 qüllə və 1 Şah Qalası var; döyüş 3 dəqiqə çəkir.</div>
      <div className="arena-lobby-cards">{CARD_IDS.map((id) => <div key={id}><img src={arenaCards[id]} alt={CARDS[id].name} width={44} height={44} draggable={false} /><span>{CARDS[id].name}</span><b>{CARDS[id].cost}</b></div>)}</div>
      <button type="button" className="arena-button" onClick={() => void startLive()}>Rəqib axtar</button>
      <button type="button" className="arena-button arena-button-alt" onClick={startBot}>Məşq döyüşü</button>
    </> : <>
      <div className="arena-waiting">Rəqib gözlənilir…</div>
      <div>Başqa oyunçu arenaya girən kimi döyüş başlayacaq.</div>
      <button type="button" className="arena-button arena-button-alt" onClick={quit}>Gözləməni dayandır</button>
    </>}
    {notice ? <div className="arena-notice">{notice}</div> : null}
    <Link to="/castles" className="arena-back">Qalalara qayıt</Link>
  </div>;

  const sim = g.sim, me = g.side, foe: Side = me === 0 ? 1 : 0;
  const vx = (x: number) => (me === 0 ? x : 1000 - x) / 10, vy = (y: number) => (me === 0 ? y : 1000 - y) / 10;
  const view = (x: number, y: number) => ({ left: `${vx(x)}%`, top: `${vy(y)}%`, zIndex: Math.round(vy(y) * 10) });
  // On-screen direction between two field points; the field is 640:907, so percentages are scaled before use.
  const aim = (x: number, y: number, tx: number, ty: number) => {
    const dx = (vx(tx) - vx(x)) * 6.4, dy = (vy(ty) - vy(y)) * 9.07, len = Math.sqrt(dx * dx + dy * dy) || 1;
    return { ax: dx / len, ay: dy / len, rot: (Math.atan2(dy, dx) * 180) / Math.PI };
  };
  const left = Math.max(0, MATCH_MS - Math.max(now, 0));
  const clock = `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, "0")}`;
  const outcome = g.result === null ? "" : g.result === 2 ? "Heç-heçə" : g.result === me ? "Qələbə!" : "Məğlubiyyət";

  return <div className="arena">
    <div className="arena-bar"><span className="arena-foe-name">{g.names[foe]}</span><b>{clock}{left <= 60000 && phase === "play" ? " ×2" : ""}</b><span className="arena-my-name">{g.names[me]}</span></div>
    <div ref={fieldRef} className="arena-field" style={{ backgroundImage: `url(${arenaField})` }} onClick={(e) => { if (!selected || phase !== "play") return; const p = fieldPoint(e.clientX, e.clientY); if (p) void play(selected, p.px, p.py); }}>
      {sim.buildings.map((b) => <div key={b.id} className={`arena-building arena-${b.kind} ${b.side === me ? "mine" : "foe"}${b.hp <= 0 ? " down" : ""}${sim.tick - b.hit < 2 ? " hit" : ""}${sim.tick - b.atk < 2 ? " atk" : ""}`} style={view(b.x, b.y)}>
        <img src={arenaBuildings[b.kind][b.side === me ? 0 : 1]} alt="" draggable={false} />
        {b.hp > 0 ? <i className={b.side === me ? "mine" : "foe"}><u style={{ width: `${(b.hp / b.max) * 100}%` }} /><em>{Math.ceil(b.hp)}</em></i> : null}
      </div>)}
      {sim.units.map((u) => {
        const attacking = sim.tick - u.atk < 3, dir = attacking ? aim(u.x, u.y, u.tx, u.ty) : null;
        return <div key={u.id} className={`arena-unit arena-unit-${u.card} ${u.side === me ? "mine" : "foe"}${attacking ? " atk" : ""}${sim.tick - u.mv < 2 ? " walk" : ""}${sim.tick - u.hit < 2 ? " hit" : ""}`} style={{ ...view(u.x, u.y), "--ax": dir?.ax ?? 0, "--ay": dir?.ay ?? 0 } as CSSProperties}>
          <i className={u.side === me ? "mine" : "foe"}><u style={{ width: `${Math.max(0, u.hp / u.max) * 100}%` }} /></i>
          <span><img src={(u.side === me ? arenaBacks : arenaCards)[u.card]} alt="" draggable={false} /></span>
        </div>;
      })}
      {sim.blasts.map((b) => <div key={b.id} className={`arena-blast${b.tick <= sim.tick ? " boom" : ""}`} style={{ ...view(b.x, b.y), "--launch-x": "50%", "--launch-y": b.side === me ? "90%" : "10%", "--target-x": `${vx(b.x)}%`, "--target-y": `${vy(b.y)}%` } as CSSProperties}><img src={arenaCards.fireball} alt="" draggable={false} /></div>)}
      {sim.fx.map((f) => {
        if (f.kind === "die") return <div key={f.id} className={`arena-die arena-unit-${f.card ?? "knight"}`} style={view(f.x, f.y)}><img src={(f.side === me ? arenaBacks : arenaCards)[f.card ?? "knight"]} alt="" draggable={false} /></div>;
        const flying = f.kind === "arrow" || f.kind === "ball";
        const number = <div key={`n${f.id}`} className={`arena-num ${f.side === me ? "foe" : "mine"}${flying ? " late" : ""}`} style={{ left: `${vx(f.tx)}%`, top: `${vy(f.ty)}%` }}>-{f.n}</div>;
        if (f.kind === "num") return number;
        const rot = aim(f.x, f.y, f.tx, f.ty).rot;
        return [
          flying
            ? <div key={f.id} className={`arena-shot arena-shot-${f.kind}`} style={{ "--fx": `${vx(f.x)}%`, "--fy": `${vy(f.y) - 4}%`, "--tx": `${vx(f.tx)}%`, "--ty": `${vy(f.ty) - 3}%`, "--rot": `${rot}deg` } as CSSProperties} />
            : <div key={f.id} className={`arena-slash arena-slash-${f.card ?? "knight"}`} style={{ left: `${vx(f.tx)}%`, top: `${vy(f.ty) - 3}%`, "--rot": `${rot}deg` } as CSSProperties} />,
          number,
        ];
      })}
      {selected && phase === "play" ? <div className={`arena-zone${selected === "fireball" ? " all" : ""}`} /> : null}
      {phase === "play" && now < 0 ? <div className="arena-overlay"><b>{Math.ceil(-now / 1000)}</b><span>Döyüş başlayır</span></div> : null}
      {phase === "result" ? <div className="arena-overlay"><b>{outcome}</b>
        <button type="button" className="arena-button" onClick={() => setPhase("lobby")}>Yenidən döyüş</button>
        <Link to="/castles" className="arena-back">Qalalara qayıt</Link>
      </div> : null}
    </div>
    <div className="arena-mana"><span>{Math.floor(mana / 1000)}</span><div><u style={{ width: `${mana / 100}%` }} /></div></div>
    <div className="arena-hand">
      {hand.map((id) => <button type="button" key={id} className={`arena-card${selected === id ? " picked" : ""}${mana < CARDS[id].cost * 1000 ? " poor" : ""}`} onPointerDown={(e) => cardDown(id, e)} onPointerMove={cardMove} onPointerUp={(e) => cardUp(e, false)} onPointerCancel={(e) => cardUp(e, true)} onClick={() => { if (dragged.current) { dragged.current = false; return; } setNotice(""); setSelected(selected === id ? null : id); }}>
        <b>{CARDS[id].cost}</b><img src={arenaCards[id]} alt="" draggable={false} /><span>{CARDS[id].name}</span>
      </button>)}
      {next ? <div className="arena-next"><span>Növbəti</span><img src={arenaCards[next]} alt={CARDS[next].name} draggable={false} /></div> : null}
    </div>
    <div className="arena-hint">{notice || (selected ? (selected === "fireball" ? "Meydanda istədiyiniz yerə buraxın." : "Öz ərazinizdə istədiyiniz yerə buraxın.") : "Kartı sürüşdürüb öz ərazinizə buraxın.")}</div>
    {ghost ? <img className="arena-ghost" src={arenaBacks[ghost.card]} alt="" draggable={false} style={{ left: ghost.x, top: ghost.y }} /> : null}
    {phase === "play" ? <button type="button" className="arena-quit" onClick={quit}>Təslim ol</button> : null}
  </div>;
}
