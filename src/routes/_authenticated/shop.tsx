import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { gameAssets as a } from "@/lib/game-assets";
import { shopItemsQuery, shopLevels, slotInfo } from "@/lib/items-data";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/shop")({
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => gameHead("Mərkəz Dükan", "Mərhələnizə uyğun əşyaları alın."), component: Shop,
});
function Shop() {
  const { user } = Route.useRouteContext();
  const { data: p } = useSuspenseQuery(profileQuery(user.id));
  const levels = shopLevels(p.level);
  const [pick, setPick] = useState(p.level); const [level, setLevel] = useState(p.level);
  const { data: items = [], isLoading } = useQuery(shopItemsQuery(level));
  const cache = useQueryClient(); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState("");
  async function buy(id: string) {
    setBusy(id); setMsg("");
    const { error } = await supabase.rpc("buy_item", { _item: id });
    setBusy("");
    if (error) { setMsg(error.message); return; }
    setMsg("Emelyat yerine yetirildi. Eşya çantaya qönderildi");
    await Promise.all([cache.invalidateQueries({ queryKey: ["profile", user.id] }), cache.invalidateQueries({ queryKey: ["owned", user.id] })]);
  }
  return <GameShell userId={user.id}>
    <GameRow icon={a.shop}><strong>Mərkəz Dükan</strong></GameRow><div className="wap-divider" />
    {msg && <p role="status" className="game-flash">{msg}</p>}
    <div className="game-shop-filter">Eşyalar: <select aria-label="Mərhələ" value={pick} onChange={(e) => setPick(Number(e.target.value))}>{levels.map((l) => <option key={l} value={l}>Mərhələ {l}</option>)}</select> <Button variant="ghost" className="game-text-link" onClick={() => setLevel(pick)}>[Ok]</Button></div>
    <div className="game-section-title">Eşyalar: Mərhələ {level}</div>
    <div className="game-inset">
      {isLoading ? <p>Yüklənir…</p> : items.length === 0 ? <p>Bu mərhələdə eşya yoxdur.</p> : items.map((it, i) => <div className="game-bag-item" key={it.id}>
        {it.icon_url && <img src={it.icon_url} alt="" />}
        <span>{i + 1}) <span className="game-item-name">{it.name}[{it.level}]</span> <small>({slotInfo(it.slot).label})</small> <img className="game-inline-icon" src={a.coin} alt="Qızıl" />{it.price_gold}</span>
        <Button variant="ghost" className="game-text-link" disabled={busy === it.id} onClick={() => buy(it.id)}>[Satın al]</Button>
      </div>)}
    </div>
    <div className="game-section-title">Mecunlar</div><div className="game-inset"><p>Hələ yoxdur.</p></div>
    <div className="game-section-title">Digər</div><div className="game-inset"><p>Hələ yoxdur.</p></div>
    <div className="wap-divider" /><GameRow icon={a.bag}><Link to="/bag">Eşya çantası</Link></GameRow>
  </GameShell>;
}
