import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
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
  const [days, setDays] = useState(1);
  const price = days === 1 ? 150 : 1500;
  return <GameShell userId={user.id}><div className="shop-service-content">
    <div className="wap-title">Vip istifadəçi ol</div>
    {active && <p className="vip-exp-note">VIP aktivdir: {new Date(until!).toLocaleString("az-AZ", { timeZone: "Asia/Baku" })} tarixinədək</p>}
    <div className="game-section-title">⭐ Vip istifadəçilərin xususiyyetleri</div>
    <div className="vip-perks">
      <div><span className="dot" />Vip Nick: <span className="vip-nick">{p.login} [{p.level}]</span></div>
      <div><span className="dot" />Tecrübe: <span className="vip-blue">+100%</span></div>
      <div><span className="dot" />Auto Bot Qalasına giriş: <span className="vip-blue">Pulsuz</span></div>
      <div><span className="dot" />Avatar: <span className="vip-blue">Pulsuz</span></div>
      <div><span className="dot" />Rengli yazı: <span className="vip-blue">Pulsuz</span></div>
    </div>
    <div style={{ margin: "6px 4px" }}>Qiymet:<br />
      <select value={days} onChange={e => setDays(Number(e.target.value))} aria-label="Qiymet">
        <option value={1}>1 gün = 150 Brilliant</option>
        <option value={30}>1 ay = 1500 Brilliant</option>
      </select>
      <button type="button" className="vip-buy" disabled={busy || p.brilliant < price} onClick={() => buy(days)}>Vip al</button>
    </div>
    {msg && <p role="status" className="game-flash">{msg}</p>}
    <div className="game-row"><Link to="/brilliant">Brilliant hesabını artır</Link></div>
    <p>Netmoney (1 man = 💎 100)</p>
    <p>Netcard (1 man = 💎 100)</p>
  </div></GameShell>;
}
