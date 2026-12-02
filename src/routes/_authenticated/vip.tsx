import { positionClass } from "@/lib/player-position";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { GameShell } from "@/components/game-shell";
import { profileQuery, gameHead } from "@/lib/game-data";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { gameAssets } from "@/lib/game-assets";
import { vipTimeLeft } from "@/lib/vip-time";
import { vipPrice } from "@/lib/vip-rules";
import vipMedal from "@/assets/vip-medal.png.asset.json";

export const Route = createFileRoute("/_authenticated/vip")({
  staticData: { sitemap: false },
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
  const left = vipTimeLeft(until, Date.now());
  const [days, setDays] = useState(1);
  const price = vipPrice(days);
  return <GameShell userId={user.id}><div className="vip-page">
    <div className="vip-heading"><div className="wap-title">Vip istifadəçi ol</div></div>
    <div className="wap-divider" />
    <div className="vip-details">
    <div className="game-section-title">⭐ Vip istifadəçilərin xususiyyetleri</div>
    <div className="vip-perks">
      <div><span className="dot" />Vip Nick: <span className={`${positionClass(p.side)} vip-nick`}>{p.login}[{p.level}]</span></div>
      <div><span className="dot" />Tecrübe: <span className="vip-blue">+100%</span></div>
      <div><span className="dot" />Auto Bot Qalasına giriş: <span className="vip-blue">Pulsuz</span></div>
      <div><span className="dot" />Avatar: <span className="vip-blue">Pulsuz</span></div>
      <div><span className="dot" />Rengli yazı: <span className="vip-blue">Pulsuz</span></div>
    </div>
    {active && until ? <div className="vip-active" suppressHydrationWarning><img className="vip-medal" src={vipMedal.url} alt="VIP" /> Siz vip istifadəçisiz bitmesine qalıb {left.days} gün. {left.hours} saat.</div> : <div className="vip-price"><b>Qiymet:</b><br />
      <select className="wap-select" value={days} onChange={e => setDays(Number(e.target.value))} aria-label="Qiymet">
        <option value={1}>1 gün = {vipPrice(1)} Brilliant</option>
        <option value={30}>1 ay = {vipPrice(30)} Brilliant</option>
      </select>
      <Button variant="wap" type="button" className="vip-buy" disabled={busy || p.brilliant < price} onClick={() => buy(days)}>Vip al</Button>
    </div>}
    {msg && <p role="status" className="game-flash">{msg}</p>}
    </div>
    <div className="vip-topup"><Link className="wap-title" to="/brilliant">Brilliant hesabını artır</Link></div>
    <div className="vip-tariff">Netmoney (1 man = <img src={gameAssets.diamond} alt="Brilliant" /> 100)</div>
    <div className="vip-tariff">Netcard (1 man = <img src={gameAssets.diamond} alt="Brilliant" /> 100)</div>
  </div></GameShell>;
}
