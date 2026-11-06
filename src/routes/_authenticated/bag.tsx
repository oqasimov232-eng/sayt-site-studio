import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { rarityClass, rarityText, bagCapacity, ownedItemsQuery, sellPrice, slotInfo } from "@/lib/items-data";
import { supabase } from "@/integrations/supabase/client";
import { RarityIcon } from "@/components/rarity-icon";

export const Route = createFileRoute("/_authenticated/bag")({ loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(ownedItemsQuery(context.user.id))]); }, head: () => gameHead("Eşya Çantası", "Döyüşçünün əşyaları və təchizatı."), component: Bag });

function Bag() {
  const { user } = Route.useRouteContext(); const { data } = useSuspenseQuery(ownedItemsQuery(user.id)); const cache = useQueryClient();
  const [view, setView] = useState<"menu" | "items">("menu");
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(""); const [sell, setSell] = useState<(typeof data)[number] | null>(null);
  const bag = data.filter((o) => !o.equipped);
  async function act(fn: "equip_item" | "sell_item", id: string, ok: string) {
    setBusy(id);
    const { error } = await supabase.rpc(fn, { _id: id });
    setBusy("");
    if (error) { toast(error.message); return; }
    await Promise.all([cache.invalidateQueries({ queryKey: ["owned", user.id] }), cache.invalidateQueries({ queryKey: ["profile", user.id] }), cache.invalidateQueries({ queryKey: ["sysmsg", user.id] })]);
    setMsg(ok);
  }
  const footer = <div className="game-bag-footer">
    <div className="wap-divider" />
    {view === "items" || msg ? <GameRow><Button variant="ghost" className="game-text-link" onClick={() => { setMsg(""); setView("menu"); }}>Eşya çantası</Button></GameRow> : null}
    <GameRow><Link to="/warrior" search={{}}>Menim döyüşçüm</Link></GameRow>
  </div>;
  if (msg) return <GameShell userId={user.id}>
    <div role="status" className="game-flash-ok">✔ {msg}</div>
    <Button className="wap-btn" onClick={() => setMsg("")}>Geri</Button>
    {footer}
  </GameShell>;
  if (sell) return <GameShell userId={user.id}>
    <div className="game-inset">"{sell.item.name}" eşyasını <b>{sellPrice(sell.price_paid)} qızıla</b> satmaq istəyirsiz?</div>
    <div className="game-confirm"><Button className="wap-btn" disabled={busy === sell.id} onClick={async () => { const s = sell; await act("sell_item", s.id, `Eşya ${sellPrice(s.price_paid)} qızıla satıldı.`); setSell(null); }}>Bəli, sat</Button>
    <Button className="wap-btn" onClick={() => setSell(null)}>Xeyr</Button></div>
    {footer}
  </GameShell>;
  if (view === "menu") return <GameShell userId={user.id}>
    <div className="wap-title">Eşya çantası</div>
    <div className="game-inset game-bag-menu">
      <div><Button variant="ghost" className="game-text-link" onClick={() => setView("items")}><strong>Eşyalar</strong></Button> ({bag.length}/{bagCapacity})</div>
      <div><Button variant="ghost" className="game-text-link" onClick={() => toast("Mecunlar hələ yoxdur")}><strong>Mecunlar</strong></Button> (0)</div>
      <div><Button variant="ghost" className="game-text-link" onClick={() => toast("Digər əşyalar hələ yoxdur")}><strong>Diger</strong></Button> (0/10)</div>
    </div>
    {footer}
  </GameShell>;
  return <GameShell userId={user.id}>
    <div>Eşyaların sayı: ({bag.length}) | Qutunun tutumu: ({bagCapacity})</div>
    {bag.length === 0 && <p className="game-inset">Çanta boşdur. <Link to="/shop">Merkez dükan</Link></p>}
    {bag.map((o) => <div className="game-bag-box" key={o.id}>
      {o.item.icon_url ? <span className={`rarity-frame ${rarityClass(o.rarity)}`}><RarityIcon src={o.item.icon_url} rarity={o.rarity} alt="" /></span> : null}
      <div>
        <Link to="/item/$id" params={{ id: o.item.id }} search={{ own: o.id }} className={`game-item-name ${rarityText(o.rarity)}`}>{o.item.name}</Link>
        <div>
          <Button variant="ghost" className="game-text-link" disabled={busy === o.id} onClick={() => act("equip_item", o.id, `Bu ${slotInfo(o.item.slot).label.toLowerCase()} geyindiniz.`)}>Geyin</Button>{" | "}
          <Button variant="ghost" className="game-text-link" disabled={busy === o.id} onClick={() => setSell(o)}>Sat</Button>
        </div>
        <Button variant="ghost" className="game-text-link" onClick={() => toast("Auksion hələ hazır deyil")}>Auksiona çixart</Button>
      </div>
    </div>)}
    {footer}
  </GameShell>;
}
