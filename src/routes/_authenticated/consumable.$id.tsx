import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { consumablesQuery } from "@/lib/consumables-data";
import { purchaseConsumable } from "@/lib/consumables.functions";
import { gameHead, profileQuery } from "@/lib/game-data";
export const Route = createFileRoute("/_authenticated/consumable/$id")({ loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(consumablesQuery)]); }, head: () => gameHead("Almaz və məcun məlumatı", "KLAN.AZ daş və məcunların canlı qiyməti və parametrləri."), component: Page });
function Page() {
  const { user } = Route.useRouteContext(); const { id } = Route.useParams(); const { data } = useSuspenseQuery(consumablesQuery); const c = data.find(c => c.id === id);
  const buy = useServerFn(purchaseConsumable); const cache = useQueryClient(); const nav = useNavigate(); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  async function purchase() { if (!c || busy) return; setBusy(true); try { await buy({ data: { id: c.id } }); await Promise.all([cache.invalidateQueries({ queryKey: ["profile", user.id] }), cache.invalidateQueries({ queryKey: ["consumables-owned", user.id] })]); setMsg("Çantaya göndərildi."); } catch (e) { setMsg(e instanceof Error ? e.message : "Alınmadı"); } finally { setBusy(false); } }
  return <GameShell userId={user.id}>{c ? <><div className="game-item-head">{c.icon_url && <img src={c.icon_url} alt={c.name} />}<div><div><b>Ad:</b> {c.name}</div><div><b>Tip:</b> {c.kind === "stone" ? "Daş" : "Məcun"}</div><div><b>Qiymet:</b> {c.price_brilliant} Brilliant</div></div></div>
    <div className="game-item-block"><div><b>Haqqında:</b> {c.description}</div><div><b>Artırma:</b> {c.boost_pct}%</div>{c.kind === "stone" ? <div><b>Uğur şansı:</b> {c.success_pct}%</div> : <div><b>Müddət:</b> 3 saat</div>}<div><b>Mexsusdur:</b> {c.affiliation}</div>{c.in_shop && <Button variant="ghost" className="game-text-link bonus-link" disabled={busy} onClick={purchase}>[Satın al]</Button>}</div></> : <p>Məhsul tapılmadı.</p>}
    {msg && <p role="status" className="game-flash">{msg}</p>}<div className="game-item-back"><Button className="wap-btn" onClick={() => nav({ to: "/consumables", search: { kind: c?.kind === "potion" ? "potion" : "stone" } })}>Geri</Button></div><GameRow><Link to="/shop">🏛️ Merkez dükan</Link></GameRow>
  </GameShell>;
}