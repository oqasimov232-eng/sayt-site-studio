import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { consumablesQuery } from "@/lib/consumables-data";
import { purchaseConsumable } from "@/lib/consumables.functions";
import { potionLabels, matchesPotionShop, type PotionStat } from "@/lib/consumable-rules";
export const Route = createFileRoute("/_authenticated/consumables")({
  staticData: { sitemap: false }, validateSearch: (s: Record<string, unknown>): { kind: "stone" | "potion"; stat?: PotionStat | undefined } => ({ kind: s["kind"] === "potion" ? "potion" : "stone", stat: s["stat"] === "damage" || s["stat"] === "hp" || s["stat"] === "defense" || s["stat"] === "heal" || s["stat"] === "exp" ? s["stat"] : undefined }), loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(consumablesQuery)]); }, head: () => gameHead("Almaz və məcun dükanı", "CLAN.AZ Brilliant ilə almaz daşları, döyüş can məcunları və vaxtla istifadə olunan məcunlar."), component: Page });
function Page() {
  const { user } = Route.useRouteContext(); const { kind, stat } = Route.useSearch(); const { data } = useSuspenseQuery(consumablesQuery);
  const [busy, setBusy] = useState(""); const [msg, setMsg] = useState(""); const cache = useQueryClient(); const buy = useServerFn(purchaseConsumable);
  async function purchase(id: string) { if (busy) return; setBusy(id); try { await buy({ data: { id } }); await Promise.all([cache.invalidateQueries({ queryKey: ["profile", user.id] }), cache.invalidateQueries({ queryKey: ["consumables-owned", user.id] })]); setMsg("Əməliyyat yerinə yetirildi. Çantaya göndərildi."); } catch (e) { setMsg(e instanceof Error ? e.message : "Alınmadı"); } finally { setBusy(""); } }
  const rows = data.filter(c => c.in_shop && c.kind === kind && (kind === "stone" || matchesPotionShop(c.potion_stat, stat)));
  return <GameShell userId={user.id}><div className="wap-title">{kind === "stone" ? "Almaz daşları" : stat === "heal" ? "Döyüşdə istifadə olunan can məcunları" : stat ? `${potionLabels[stat]} məcunları` : "Vaxt ilə olan məcunlar"}</div>
    {msg && <p className="game-flash" role="status">{msg}</p>}
    <div className="consumable-list">{rows.length ? rows.map((c, i) => <div key={c.id} className="consumable-list-row"><div>{i + 1}). <Link className="bonus-link" to="/consumable/$id" params={{ id: c.id }}>{c.name}</Link> <em>{c.price_brilliant} Brilliant</em> <Button variant="ghost" className="game-text-link bonus-link" disabled={!!busy} onClick={() => purchase(c.id)}>[Satın al]</Button></div><div>*******</div></div>) : <p>Hələ məhsul əlavə edilməyib.</p>}</div>
    <GameRow><Link to="/bag">Eşya çantası</Link></GameRow><GameRow><Link to="/shop">🏛️ Merkez dükan</Link></GameRow>
  </GameShell>;
}