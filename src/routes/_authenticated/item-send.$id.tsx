import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ownedConsumablesQuery } from "@/lib/consumables-data";
import { sendStones } from "@/lib/stone-transfers.functions";
import { useState } from "react";
import { ListPager, pageSlice } from "@/components/list-pager";
import { Button } from "@/components/ui/button";
import { GameShell } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { ownedItemsQuery, rarityClass, rarityText, enhancementLabel } from "@/lib/items-data";
import { RarityIcon } from "@/components/rarity-icon";
import { ItemTransfers } from "@/components/item-transfers";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/item-send/$id")({
  staticData: { sitemap: false },
  loader: async ({ context, params }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(params.id)), context.queryClient.ensureQueryData(ownedItemsQuery(context.user.id)), context.queryClient.ensureQueryData(ownedConsumablesQuery(context.user.id))]); },
  head: () => gameHead("Eşya göndər", "Başqa oyunçuya eşya və almaz hədiyyə et və ya Qızıl qarşılığında göndər."), component: Send,
});

const digits = (v: string) => v.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 9);

function Send() {
  const { user } = Route.useRouteContext(); const { id } = Route.useParams(); const cache = useQueryClient();
  const { data: target } = useSuspenseQuery(profileQuery(id)); const { data: items } = useSuspenseQuery(ownedItemsQuery(user.id));
  const { data: consumables } = useSuspenseQuery(ownedConsumablesQuery(user.id));
  const stoneAction = useServerFn(sendStones);
  const [quantity, setQuantity] = useState<Record<string, string>>({});
  const [price, setPrice] = useState<Record<string, string>>({}); const [unbind, setUnbind] = useState<Record<string, boolean>>({});
  const [potionMode, setPotionMode] = useState(false); const [page, setPage] = useState(0); const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [ok, setOk] = useState(false);
  async function send(owned: string) {
    if (busy) return; setBusy(true); setErr("");
    const { error } = await supabase.rpc("item_transfer_action", { _action: "send", _target: id, _owned: owned, _price: Number(price[owned] ?? "0"), _unbind: !!unbind[owned] });
    if (error) setErr(error.message); else setOk(true);
    await Promise.all([cache.invalidateQueries({ queryKey: ["owned", user.id] }), cache.invalidateQueries({ queryKey: ["item-transfers", user.id] }), cache.invalidateQueries({ queryKey: ["profile", user.id] })]);
    setBusy(false);
  }
  async function sendStone(catalog: string) {
    if (busy) return; setBusy(true); setErr(""); setOk(false);
    try {
      await stoneAction({ data: { target: id, catalog, quantity: Number(quantity[catalog] ?? "1"), price: Number(price[catalog] ?? "0") } });
      setOk(true);
      await Promise.all([cache.invalidateQueries({ queryKey: ["consumables-owned", user.id] }), cache.invalidateQueries({ queryKey: ["item-transfers", user.id] })]);
    } catch (e) { setErr(e instanceof Error ? e.message : "Yenidən cəhd edin."); }
    finally { setBusy(false); }
  }
  const stones = Array.from(new Map(consumables.filter(o => o.kind === (potionMode ? "potion" : "stone") && o.item).map(o => [o.consumable_id, o])).values());
  const list = items.filter((o) => !o.equipped);
  return <GameShell userId={user.id}>
    <ItemTransfers userId={user.id} />
    <div className="wap-title">{target.login} ləqəbli şəxsə eşya göndər</div>
    <p className="item-send-note">Diqqət: Qiymət 0 yazıldıqda qarşı tərəfə eşya hədiyyə olaraq göndərilir</p>
    {err && <div role="alert" className="game-flash">{err}</div>}
    {ok && <div role="status" className="game-flash-ok">✔ Eşya göndərildi.</div>}
    {id !== user.id && <>
      <div className="game-row"><Button variant="ghost" className="game-text-link" onClick={() => { setPotionMode(!potionMode); setErr(""); setOk(false); }}>{potionMode ? "Əşya göndər" : "Məcun göndər"}</Button></div>
      <h2 className="wap-title">{potionMode ? "Çantamdakı Məcunlar" : "Çantamdakı Almazlar"}</h2>
      {stones.length === 0 && <p className="game-inset">{potionMode ? "Çantanızda məcun yoxdur." : "Çantanızda almaz yoxdur."}</p>}
      {stones.map(o => { const count = consumables.filter(c => c.consumable_id === o.consumable_id).length; return <div key={o.consumable_id} className="item-send-row">
        <div className="item-send-name"><img src={o.item?.icon_url} alt="" width={40} height={40} /><span>{o.item?.name} ({count} ədəd)</span></div>
        <label>Say<input type="number" min={1} max={count} value={quantity[o.consumable_id] ?? "1"} onChange={e => setQuantity({ ...quantity, [o.consumable_id]: digits(e.target.value) })} /></label>
        <label>Ümumi qiymət (Qızıl)<input inputMode="numeric" value={price[o.consumable_id] ?? "0"} onFocus={e => e.currentTarget.select()} onChange={e => setPrice({ ...price, [o.consumable_id]: digits(e.target.value) })} /></label>
        <Button variant="wap" disabled={busy || Number(quantity[o.consumable_id] ?? "1") < 1 || Number(quantity[o.consumable_id] ?? "1") > count} onClick={() => void sendStone(o.consumable_id)}>OK</Button>
      </div>; })}
    </>}
    {potionMode ? null : id === user.id ? <p className="game-inset">Özünüzə eşya göndərə bilməzsiniz.</p> : list.length === 0 ? <p className="game-inset">Çantanızda eşya yoxdur.</p> : pageSlice(list, page).map((o) => <div key={o.id} className="item-send-row">
      <div className="item-send-name"><span className={`rarity-frame ${rarityClass(o.rarity)}`}><RarityIcon src={o.item.icon_url} rarity={o.rarity} alt="" /></span><Link to="/item/$id" params={{ id: o.item.id }} search={{ own: o.id }} className={rarityText(o.rarity)}>{o.item.name}{enhancementLabel(o.enhancement_pct)}</Link></div>
      <label>Təklif edəcəyiniz qiymət<input inputMode="numeric" value={price[o.id] ?? "0"} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setPrice({ ...price, [o.id]: digits(e.target.value) })} /></label>
      {o.bound_to && <label className="item-send-unbind"><input type="checkbox" checked={!!unbind[o.id]} onChange={(e) => setUnbind({ ...unbind, [o.id]: e.target.checked })} /> Məxsusluğu silib göndər (10 Brilliant)</label>}
      <Button className="wap-btn" disabled={busy} onClick={() => send(o.id)}>OK</Button>
    </div>)}
    {id !== user.id && !potionMode && <ListPager total={list.length} page={page} onPage={setPage} />}
    <Link to="/warrior" search={{ id }} className="wap-btn item-send-back">Geri</Link>
  </GameShell>;
}
