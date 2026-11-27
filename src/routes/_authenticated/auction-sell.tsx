import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { ownedItemsQuery, rarityClass, rarityText, enhancementLabel } from "@/lib/items-data";
import { ownedConsumablesQuery } from "@/lib/consumables-data";
import { auctionDurations } from "@/lib/auction-data";
import { RarityIcon } from "@/components/rarity-icon";
import { supabase } from "@/integrations/supabase/client";
import { gameAssets as a } from "@/lib/game-assets";

type Search = { kind: "item" | "consumable"; id: string };
export const Route = createFileRoute("/_authenticated/auction-sell")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): Search => ({ kind: s["kind"] === "consumable" ? "consumable" : "item", id: typeof s["id"] === "string" ? s["id"] : "" }),
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(ownedItemsQuery(context.user.id)), context.queryClient.ensureQueryData(ownedConsumablesQuery(context.user.id))]); },
  head: () => gameHead("Auksiona çıxart", "Eşyanı auksionda satışa çıxart."), component: Sell,
});

const digits = (v: string) => v.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 9);

function Sell() {
  const { user } = Route.useRouteContext(); const { kind, id } = Route.useSearch(); const nav = useNavigate(); const cache = useQueryClient();
  const { data: items } = useSuspenseQuery(ownedItemsQuery(user.id)); const { data: cons } = useSuspenseQuery(ownedConsumablesQuery(user.id));
  const it = kind === "item" ? items.find((o) => o.id === id) : undefined; const c = kind === "consumable" ? cons.find((o) => o.id === id) : undefined;
  const [min, setMin] = useState("0"); const [max, setMax] = useState("0"); const [hours, setHours] = useState(3);
  const [err, setErr] = useState(""); const [done, setDone] = useState(false); const [busy, setBusy] = useState(false);
  const back = () => nav({ to: "/bag", search: { view: c?.kind === "potion" ? "potions" : "items" } });
  const name = it ? it.item.name + enhancementLabel(it.enhancement_pct) : c?.item?.name;
  async function submit() {
    if (busy) return; setErr("");
    if (it?.bound_to) { setErr("Məxsusluğu olan əşyanı auksiona qoymaq olmaz"); return; }
    if (it?.equipped) { setErr("Geynilmiş əşyaları auksiona qoymaq olmaz"); return; }
    setBusy(true);
    const { error } = await supabase.rpc("auction_list", { _kind: kind, _owned: id, _min: Number(min), _max: Number(max), _hours: hours });
    if (error) { setBusy(false); setErr(error.message); return; }
    setDone(true);
    await Promise.all([cache.invalidateQueries({ queryKey: ["owned", user.id] }), cache.invalidateQueries({ queryKey: ["consumables-owned", user.id] }), cache.invalidateQueries({ queryKey: ["auction"] }), cache.invalidateQueries({ queryKey: ["sysmsg", user.id] })]);
    setBusy(false);
  }
  const footer = <div className="auction-links"><GameRow icon={a.auction}><Link to="/auction">Auksion</Link></GameRow><GameRow icon={a.auction}><Link to="/auction" search={{ mine: true }}>Menim Auksionum</Link></GameRow><GameRow icon={a.bag}><Link to="/bag">Satış Yeri</Link></GameRow></div>;
  if (done) return <GameShell userId={user.id}><div role="status" className="game-flash-ok">✔ Eşya auksiona çıxarıldı.</div><Button className="wap-btn" onClick={back}>Geri</Button>{footer}</GameShell>;
  if (!it && !c) return <GameShell userId={user.id}><p className="game-inset">Eşya tapılmadı.</p><Button className="wap-btn" onClick={back}>Geri</Button>{footer}</GameShell>;
  return <GameShell userId={user.id}>
    <div className="auction-sell-head">
      {it ? <span className={`rarity-frame ${rarityClass(it.rarity)}`}><RarityIcon src={it.item.icon_url} rarity={it.rarity} alt="" /></span> : c?.item?.icon_url ? <img src={c.item.icon_url} alt="" /> : null}
      <span>» <span className={it ? rarityText(it.rarity) : "auction-green"}>{name}</span></span>
    </div>
    {err && <div role="alert" className="game-flash">{err}</div>}
    <div className="auction-sell">
      <b>Ne geder qızıla?:</b>
      <label>Min. <input inputMode="numeric" value={min} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setMin(digits(e.target.value))} /></label>
      <label>Max. <input inputMode="numeric" value={max} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setMax(digits(e.target.value))} /></label>
      <b className="auction-dur">Müddət:</b>
      <select value={hours} onChange={(e) => setHours(Number(e.target.value))}>{auctionDurations.map((d) => <option key={d.hours} value={d.hours}>{d.label}</option>)}</select>
      <div className="auction-submit"><Button className="wap-btn" disabled={busy} onClick={submit}>Satışa çıxart</Button></div>
    </div>
    <div className="auction-sep" />
    <Button className="wap-btn" onClick={back}>Geri</Button>
    {footer}
  </GameShell>;
}
