import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { shieldQuery } from "@/lib/pvp-data";
import { pvpAction } from "@/lib/pvp.functions";
import { shieldClock, shieldSeconds } from "@/lib/pvp-rules";
import { Button } from "./ui/button";

export function ProfileCombatStatus({ target, own }: { target: string; own: boolean }) {
  const { data, isError } = useQuery(shieldQuery(target)); const nav = useNavigate(); const cache = useQueryClient();
  const [elapsed, setElapsed] = useState(0); const [busy,setBusy] = useState(false); const [error,setError] = useState("");
  useEffect(() => { setElapsed(0); const timer = setInterval(() => setElapsed(v => v+1000),1000); return () => clearInterval(timer); }, [data]);
  const seconds = data ? shieldSeconds(data.until,Date.parse(data.server_now)+elapsed) : 0;
  async function attack() {
    setBusy(true); setError("");
    try { const result = await pvpAction({ data: { action: "start", target } }); await cache.invalidateQueries({ queryKey: ["pvp"] }); if (result.battle) await nav({ to: "/pvp/$id", params: { id: result.battle }, ignoreBlocker: true }); }
    catch(e) { setError(e instanceof Error ? e.message : "Hücum edilmədi."); } finally { setBusy(false); }
  }
  return <div>Status: <span className="game-stat">{!data ? isError ? "Yoxlanılmadı" : "Yüklənir…" : seconds>0 ? `🛡 Qalxan ${shieldClock(seconds)}` : "⚔ Qılınc"}</span>{own ? <> <Link to="/shield">[Qalxan Statusu]</Link></> : <Button variant="ghost" className="game-text-link" disabled={!data || seconds>0 || busy} onClick={attack}>[Hücum et]</Button>}{error && <p role="alert" className="wap-error">{error}</p>}</div>;
}