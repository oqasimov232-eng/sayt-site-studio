import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GameShell } from "@/components/game-shell";
import { profileQuery, gameHead } from "@/lib/game-data";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/vip")({
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => gameHead("Vip istifadəçi ol", "CLAN.AZ VIP statusu: 2 qat təcrübə, pulsuz avatarlar və Vip Qalası."),
  component: Vip,
});

function Vip() {
  const { user } = Route.useRouteContext();
  const { data: p } = useSuspenseQuery(profileQuery(user.id));
  const cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const until = (p as { vip_until?: string | null }).vip_until;
  const active = !!until && new Date(until) > new Date();
  async function buy(days: number) {
    if (busy) return; setBusy(true);
    const { error } = await supabase.rpc("buy_vip", { _days: days });
    setMsg(error ? error.message : "VIP statusu aktivləşdi.");
    await cache.invalidateQueries({ queryKey: ["profile", user.id] });
    setBusy(false);
  }
  return <GameShell userId={user.id}><div className="shop-service-content">
    <div className="wap-title">Vip istifadəçi ol</div>
    {active ? <p className="vip-badge">★ VIP aktivdir: {new Date(until!).toLocaleString("az-AZ")} tarixinədək</p> : <p>Sizin VIP statusunuz yoxdur.</p>}
    <div className="wap-divider" />
    <p>VIP imtiyazları:</p>
    <p>• Moblardan 2 qat təcrübə (16 yox, 32)</p>
    <p>• Avatarlar 0 Brilliant</p>
    <p>• Profildə VIP nişanı</p>
    <p>• Vip Qalasına giriş (tezliklə)</p>
    <div className="wap-divider" />
    <p>1 gün — 150 Brilliant <Button variant="ghost" className="game-text-link" disabled={busy || p.brilliant < 150} onClick={() => buy(1)}>Vip al</Button></p>
    <p>1 ay — 1500 Brilliant <Button variant="ghost" className="game-text-link" disabled={busy || p.brilliant < 1500} onClick={() => buy(30)}>Vip al</Button></p>
    <p>Sizin balans: {p.brilliant} Brilliant</p>
    {msg && <p role="status" className="game-flash">{msg}</p>}
    <div className="game-row"><Link to="/brilliant">Brilliant Hesabını artır</Link></div>
  </div></GameShell>;
}
