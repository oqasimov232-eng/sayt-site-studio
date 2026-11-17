import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { GameShell, GameRow } from "@/components/game-shell";
import { Button } from "@/components/ui/button";
import { profileQuery, gameHead } from "@/lib/game-data";
import { shieldAction } from "@/lib/pvp.functions";
import { shieldQuery } from "@/lib/pvp-data";
import { shieldPlans, shieldOpening } from "@/lib/pvp-rules";
import shield from "@/assets/shop-icon-shield.png.asset.json";

export const Route = createFileRoute("/_authenticated/shield")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)),context.queryClient.ensureQueryData(shieldQuery(context.user.id))]); },
  head: () => gameHead("Qalxan Statusu", "Qızıl ilə qorunma müddəti alın və qalxanı vaxtından əvvəl açın."), component: Shield,
});
function Shield() {
  const { user } = Route.useRouteContext(); const cache = useQueryClient(); const { data } = useSuspenseQuery(shieldQuery(user.id));
  const [busy,setBusy] = useState(false); const [message,setMessage] = useState("");
  async function run(action: "buy" | "open", value: number) {
    setBusy(true); setMessage("");
    try { await shieldAction({ data: { action,value } }); await Promise.all([cache.invalidateQueries({ queryKey: ["shield"] }),cache.invalidateQueries({ queryKey: ["profile",user.id] })]); setMessage("Əməliyyat yerinə yetirildi."); }
    catch(e) { setMessage(e instanceof Error ? e.message : "Əməliyyat alınmadı."); } finally { setBusy(false); }
  }
  const active = !!data.until && Date.parse(data.until)>Date.parse(data.server_now);
  return <GameShell userId={user.id}><div className="wap-title"><img className="stat-icon" src={shield.url} alt="" /> Qalxan Statusu</div>
    <div className="game-section-title">Qalxan al</div>{shieldPlans.map(p => <GameRow key={p.hours}>{p.label} — {p.gold.toLocaleString("az-AZ")} Qızıl <Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run("buy",p.hours)}>[Satın al]</Button></GameRow>)}
    {active && <><div className="game-section-title">Qalxanı tərk et</div>{shieldOpening.map(o => <GameRow key={o.minutes}>{o.minutes ? `${o.minutes} dəqiqə sonra` : "Dərhal"} — {o.gold.toLocaleString("az-AZ")} Qızıl <Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run("open",o.minutes)}>[Aç]</Button></GameRow>)}</>}
    {message && <p role="status" className="game-inset">{message}</p>}<div className="wap-divider" /><GameRow><Link to="/warrior">Döyüşçüm</Link></GameRow><GameRow><Link to="/shop">Mərkəz dükan</Link></GameRow>
  </GameShell>;
}