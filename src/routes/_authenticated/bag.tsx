import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { gameAssets } from "@/lib/game-assets";
import { bagCapacity, ownedItemsQuery, sellPrice, slotInfo } from "@/lib/items-data";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/bag")({ loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(ownedItemsQuery(context.user.id))]); }, head: () => gameHead("Eşya Çantası", "Döyüşçünün əşyaları və təchizatı."), component: Bag });
function Bag() {
  const { user } = Route.useRouteContext(); const { data } = useSuspenseQuery(ownedItemsQuery(user.id)); const cache = useQueryClient();
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState("");
  const bag = data.filter((o) => !o.equipped);
  async function act(fn: "equip_item" | "sell_item", id: string, ok: string) {
    setBusy(id); setMsg("");
    const { error } = await supabase.rpc(fn, { _id: id });
    setBusy("");
    if (error) { setMsg(error.message); return; }
    setMsg(ok);
    await Promise.all([cache.invalidateQueries({ queryKey: ["owned", user.id] }), cache.invalidateQueries({ queryKey: ["profile", user.id] })]);
  }
  return <GameShell userId={user.id}>
    <GameRow icon={gameAssets.bag}><strong>Eşya çantası</strong></GameRow><div className="wap-divider" />
    {msg && <div role="status" className="game-flash">{msg} <Link to="/warrior" search={{}}>[Geri]</Link></div>}
    <div className="game-inset">Eşyalar ({bag.length}) / Mecunlar (0) / Diger (0/10)<br />Eşyaların sayı: ({bag.length}) | Qutunun tutumu: ({bagCapacity})</div>
    {bag.length === 0 && <p className="game-inset">Çanta boşdur. <Link to="/shop">Mərkəz dükan</Link></p>}
    {bag.map((o) => <div className="game-bag-item" key={o.id}>
      {o.item.icon_url && <img src={o.item.icon_url} alt="" />}
      <span className="game-item-name">{o.item.name} [{o.item.level}]</span>
      <span>
        <Button variant="ghost" className="game-text-link" disabled={busy === o.id} onClick={() => act("equip_item", o.id, `Bu ${slotInfo(o.item.slot).label.toLowerCase()} geyindiniz.`)}>[Geyin</Button>
        <Button variant="ghost" className="game-text-link" disabled={busy === o.id} onClick={() => { if (confirm(`${sellPrice(o.price_paid)} qızıla satılsın?`)) void act("sell_item", o.id, `Eşya ${sellPrice(o.price_paid)} qızıla satıldı.`); }}>| Sat</Button>
        <Button variant="ghost" className="game-text-link" onClick={() => toast("Auksion hələ hazır deyil")}>| Auksiona çıxart]</Button>
      </span>
    </div>)}
    <div className="wap-divider" /><GameRow icon={gameAssets.shop}><Link to="/shop">Merkez dükan</Link></GameRow>
  </GameShell>;
}
