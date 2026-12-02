import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { shieldQuery } from "@/lib/pvp-data";
import { duelAction, pvpAction } from "@/lib/pvp.functions";
import { shieldClock, shieldSeconds, pvpLevelAllowed } from "@/lib/pvp-rules";
import { PlayerName } from "./player-name";
import { gameAssets } from "@/lib/game-assets";
import { mobNameClass } from "@/lib/mob-name";
import { Button } from "./ui/button";
import { useServerFn } from "@tanstack/react-start";

export function ProfileCombatStatus({ target, own, attackOnly = false, level, opponentLevel }: { target: string; own: boolean; attackOnly?: boolean; level?: number; opponentLevel?: number }) {
  const { data, isError } = useQuery(shieldQuery(target)); const nav = useNavigate(); const cache = useQueryClient();
  const start = useServerFn(pvpAction); const sendDuel = useServerFn(duelAction);
  const [elapsed, setElapsed] = useState(0); const [busy,setBusy] = useState<"attack" | "duel" | null>(null); const [error,setError] = useState("");
  const pending = useRef(false);
  useEffect(() => { setElapsed(0); const timer = setInterval(() => setElapsed(v => v+1000),1000); return () => clearInterval(timer); }, [data]);
  const seconds = data ? shieldSeconds(data.until,Date.parse(data.server_now)+elapsed) : 0;
  async function attack() {
    if (pending.current) return;
    if (data?.online === false) { setError("Bu oyunçu oyunda deyil"); return; }
    if (level !== undefined && opponentLevel !== undefined && !pvpLevelAllowed(level,opponentLevel)) { setError("Səviyyə fərqi 1-dən çoxdur. Bu oyunçuya hücum edə bilməzsiniz."); return; }
    pending.current = true; setBusy("attack"); setError("");
    try { const result = await start({ data: { action: "start", target } }); await Promise.all([cache.invalidateQueries({ queryKey: ["pvp"] }),cache.invalidateQueries({ queryKey: ["pvp-arena"] }),cache.invalidateQueries({ queryKey: ["shield"] })]); if (result.battle) await nav({ to: "/pvp/$id", params: { id: result.battle }, ignoreBlocker: true }); }
    catch(e) { setError(e instanceof Error ? e.message : "Hücum edilmədi."); void cache.invalidateQueries({ queryKey: ["shield",target] }); } finally { pending.current = false; setBusy(null); }
  }
  async function duel() {
    if (pending.current) return;
    if (data?.online === false) { setError("Bu oyunçu oyunda deyil"); return; }
    if (level !== undefined && opponentLevel !== undefined && !pvpLevelAllowed(level,opponentLevel)) { setError("Duel üçün səviyyə fərqi ən çox 1 olmalıdır."); return; }
    pending.current = true; setBusy("duel"); setError("");
    try { await sendDuel({ data: { action: "send", target } }); await cache.invalidateQueries({ queryKey: ["pvp"] }); }
    catch(e) { setError(e instanceof Error ? e.message : "Duel göndərilmədi."); } finally { pending.current = false; setBusy(null); }
  }
  if (attackOnly) return <div className={data?.mob||data?.duel||data?.attacked_by ? "game-row" : "pvp-attack-wrap"}>{data?.mob ? <><img src={gameAssets.arena} alt="" /><span>Döyüşdədir: <b className={mobNameClass(data.mob.name)}>{data.mob.name} [{data.mob.level}]</b> ({data.mob.hp}/{data.mob.max_hp})</span></> : data?.duel ? <><img src={gameAssets.arena} alt="" /><span>Döyüşdədir: {data.duel.player&&<><PlayerName player={data.duel.player}/> vs </>}{data.duel.opponents.map(p=><PlayerName key={p.id} player={p} />)} {!data.duel.finished&&!data.duel.is_duel&&!data.duel.is_group&&<Link to="/pvp/$id/assist" params={{ id:data.duel.id }}>Köməyə get</Link>}</span></> : data?.attacked_by ? <><img src={gameAssets.arena} alt="" /><span>Hücum edib: <PlayerName player={data.attacked_by} /></span></> : <><Button variant="wap" className="pvp-attack-btn" disabled={!data || seconds>0 || busy === "duel" || (level !== undefined && opponentLevel !== undefined && !pvpLevelAllowed(level,opponentLevel))} onClick={duel}>Duel et</Button><Button variant="wap" className="pvp-attack-btn" disabled={!data || seconds>0 || busy === "attack"} onClick={attack}>Hücum et</Button></>}{error && <p role="alert" className="wap-error">{error}</p>}</div>;
  return <div>Status: <span className="game-stat">{!data ? isError ? "Yoxlanılmadı" : "—" : seconds>0 ? `🛡 Qalxan ${shieldClock(seconds)}` : "⚔ Qılınc"}</span>{own && <> <Link to="/shield">[Qalxan Statusu]</Link></>}</div>;
}