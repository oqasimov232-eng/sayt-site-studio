import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery, equipmentQuery, equipmentSlots } from "@/lib/game-data";
import { gameAssets } from "@/lib/game-assets";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/bag")({ loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(equipmentQuery(context.user.id))]); }, head: () => gameHead("Eşya Çantası", "Döyüşçünün əşyaları və təchizatı."), component: Bag });
function Bag() {
  const { user } = Route.useRouteContext(); const { data } = useSuspenseQuery(equipmentQuery(user.id)); const cache = useQueryClient(); const [error, setError] = useState("");
  return <GameShell userId={user.id}><GameRow icon={gameAssets.bag}>Menim çantam</GameRow><div className="wap-divider" />{equipmentSlots.map(e => { const on = data.find(row => row.slot === e.slot)?.equipped ?? true; return <div className="game-bag-item" key={e.slot}><img src={gameAssets[e.slot]} alt="" /><span className="game-item-name">{e.item} [1]</span><Button variant="ghost" className="game-text-link" onClick={async () => { const { error: err } = await supabase.rpc("set_player_equipment", { _slot: e.slot, _equipped: !on }); if (err) setError("Təchizat dəyişmədi"); else await cache.invalidateQueries({ queryKey: ["equipment", user.id] }); }}>[{on ? "Çıxart" : "Geyin"}]</Button></div>; })}{error && <p role="alert" className="wap-error">{error}</p>}</GameShell>;
}