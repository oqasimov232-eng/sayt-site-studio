import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { gameAssets } from "@/lib/game-assets";
import { bagPlans, type BagStatus } from "@/lib/bag-rules";
import { bagUpgradeQuery, useBagUpgrade } from "@/lib/bag-upgrades-data";
import { purchaseBagUpgrade } from "@/lib/bag-upgrades.functions";

export const Route = createFileRoute("/_authenticated/bag-upgrades")({
  staticData: { sitemap: false },
  loader: async ({ context }) => {
    await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(bagUpgradeQuery(context.user.id))]);
  },
  head: () => gameHead("Aylıq əşya çantaları", "CLAN.AZ mərkəzi dükanda 30 günlük əşya çantaları: 34, 50, 150 və 200 yer."),
  component: BagUpgrades,
});

function BagUpgrades() {
  const { user } = Route.useRouteContext();
  const status = useBagUpgrade(user.id);
  const cache = useQueryClient();
  const purchase = useServerFn(purchaseBagUpgrade);
  const [selected, setSelected] = useState<(typeof bagPlans)[number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const active = status.capacity > 24 && status.expires_at;
  const remainingDays = Math.ceil(Math.max(0, Date.parse(status.expires_at ?? "") - status.now) / 86400000);

  async function buy() {
    if (!selected || busy) return;
    setBusy(true); setError("");
    try {
      const result: BagStatus = await purchase({ data: { capacity: selected.capacity } });
      cache.setQueryData(bagUpgradeQuery(user.id).queryKey, result);
      void cache.invalidateQueries({ queryKey: ["profile", user.id] });
      setMessage(`${selected.capacity} yerlik çanta alındı. Müddət: 30 gün.`);
      setSelected(null);
    } catch (e) { setError(e instanceof Error ? e.message : "Çanta alınmadı."); }
    finally { setBusy(false); }
  }

  return <GameShell userId={user.id}>
    <div className="game-inset">Siz buradan çantanızın tutumunu artıra bilərsiz<br />Hər birinin müddəti 30 gün təşkil edir</div>
    <div className="wap-divider" />
    {active && <div className="game-inset">Aktiv çanta: {status.capacity} yer | Qalan müddət: {remainingDays} gün<br />Bitmə vaxtı: {new Intl.DateTimeFormat("az-AZ", { timeZone: "Asia/Baku", dateStyle: "short", timeStyle: "short", hourCycle: "h23" }).format(new Date(status.expires_at ?? ""))}</div>}
    {message && <div role="status" className="game-flash-ok">✔ {message}</div>}
    {error && <p role="alert" className="game-inset">{error}</p>}
    {selected ? <>
      <div className="game-inset">{selected.capacity} yerlik çantanı {selected.amount} {selected.label} qarşılığında 30 günə almaq istəyirsiniz?<br />{active && selected.capacity === status.capacity ? "Mövcud müddətə 30 gün əlavə olunacaq." : active ? "Yeni çanta alındığı andan 30 gün qüvvədə olacaq." : ""}</div>
      <div className="game-confirm"><Button className="wap-btn" disabled={busy} onClick={buy}>Bəli, al</Button><Button className="wap-btn" disabled={busy} onClick={() => { setSelected(null); setError(""); }}>Xeyr</Button></div>
    </> : <div className="game-shop-list">{bagPlans.map((plan, i) => <div className="game-shop-row" key={plan.capacity}>
      {i + 1}) Çanta tutumu {plan.capacity}: <em>{plan.amount} {plan.label}</em>{" "}
      <Button variant="ghost" className="game-text-link bonus-link" disabled={busy || status.capacity > plan.capacity} onClick={() => { setSelected(plan); setError(""); setMessage(""); }}>[Satın al]</Button>
    </div>)}</div>}
    <div className="wap-divider" />
    <GameRow icon={gameAssets.bag}><Link to="/bag">Eşya çantası</Link></GameRow>
    <GameRow icon={gameAssets.shop}><Link to="/shop">Mərkəzi dükan</Link></GameRow>
  </GameShell>;
}