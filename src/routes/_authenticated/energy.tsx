import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GameShell } from "@/components/game-shell";
import { profileQuery, gameHead } from "@/lib/game-data";
import { energyPackages, energyPurchaseError } from "@/lib/visual-product-rules";
import { supabase } from "@/integrations/supabase/client";
export const Route = createFileRoute("/_authenticated/energy")({
  staticData: { sitemap: false }, loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)), head: () => gameHead("Enerji al", "CLAN.AZ Brilliant ilə 25 və ya 50 enerji alışı."), component: Energy });
function Energy() {
  const { user } = Route.useRouteContext(); const { data: p } = useSuspenseQuery(profileQuery(user.id)); const cache = useQueryClient(); const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  return <GameShell userId={user.id}><div className="energy-service-content">
    {p.energy <= 10 && <div className="wap-title service-title">Enerji al</div>}
    {p.energy <= 10 && <div className="wap-divider" />}
    <div className={p.energy > 10 ? "energy-unavailable" : "energy-panel"}>{p.energy > 10 ? <p>Sizin 10-dan cox enerjiniz var.</p> : energyPackages.map(pack => <div className="energy-option" key={pack.amount}><Button variant="ghost" className="game-text-link" disabled={busy || p.brilliant < pack.cost} onClick={async () => {
      const problem = energyPurchaseError(p.energy, p.brilliant, pack.amount); if (problem) { setMessage(problem); return; }
      setBusy(true); try { const { error } = await supabase.rpc("buy_energy", { _amount: pack.amount }); if (error) throw new Error(error.message); setMessage(`${pack.amount} enerji alındı.`); } catch (err) { setMessage(err instanceof Error ? err.message : "Alış baş tutmadı"); } finally { await cache.invalidateQueries({ queryKey: ["profile", user.id] }); setBusy(false); }
    }}>{pack.amount} enerji {pack.cost} brilliant</Button></div>)}</div>
    {p.energy <= 10 && p.brilliant < 7 && <p className="wap-error">Brilliant kifayət etmir.</p>}
    {message && <p className="game-flash" role="status">{message}</p>}
    <div className="wap-divider" /><div className="game-row"><Link to="/shop">Enerji Panel</Link></div>
  </div></GameShell>;
}