import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GameShell } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { ownedItemsQuery, rarityClass, rarityText, enhancementLabel } from "@/lib/items-data";
import { RarityIcon } from "@/components/rarity-icon";
import { ItemTransfers } from "@/components/item-transfers";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/item-send/$id")({
  staticData: { sitemap: false },
  loader: async ({ context, params }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(params.id)), context.queryClient.ensureQueryData(ownedItemsQuery(context.user.id))]); },
  head: () => gameHead("Eşya göndər", "Başqa oyunçuya eşya göndər."), component: Send,
});

const digits = (v: string) => v.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 9);

function Send() {
  const { user } = Route.useRouteContext(); const { id } = Route.useParams(); const cache = useQueryClient();
  const { data: target } = useSuspenseQuery(profileQuery(id)); const { data: items } = useSuspenseQuery(ownedItemsQuery(user.id));
  const [price, setPrice] = useState<Record<string, string>>({}); const [unbind, setUnbind] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [ok, setOk] = useState(false);
  async function send(owned: string) {
    if (busy) return; setBusy(true); setErr("");
    const { error } = await supabase.rpc("item_transfer_action", { _action: "send", _target: id, _owned: owned, _price: Number(price[owned] ?? "0"), _unbind: !!unbind[owned] });
    if (error) setErr(error.message); else setOk(true);
    await Promise.all([cache.invalidateQueries({ queryKey: ["owned", user.id] }), cache.invalidateQueries({ queryKey: ["item-transfers", user.id] }), cache.invalidateQueries({ queryKey: ["profile", user.id] })]);
    setBusy(false);
  }
  const list = items.filter((o) => !o.equipped);
  return <GameShell userId={user.id}>
    <ItemTransfers userId={user.id} />
    <div className="wap-title">{target.login} ləqəbli şəxsə eşya göndər</div>
    <p className="item-send-note">Diqqət: Qiymət 0 yazıldıqda qarşı tərəfə eşya hədiyyə olaraq göndərilir</p>
    {err && <div role="alert" className="game-flash">{err}</div>}
    {ok && <div role="status" className="game-flash-ok">✔ Eşya göndərildi.</div>}
    {id === user.id ? <p className="game-inset">Özünüzə eşya göndərə bilməzsiniz.</p> : list.length === 0 ? <p className="game-inset">Çantanızda eşya yoxdur.</p> : list.map((o) => <div key={o.id} className="item-send-row">
      <div className="item-send-name"><span className={`rarity-frame ${rarityClass(o.rarity)}`}><RarityIcon src={o.item.icon_url} rarity={o.rarity} alt="" /></span><Link to="/item/$id" params={{ id: o.item.id }} search={{ own: o.id }} className={rarityText(o.rarity)}>{o.item.name}{enhancementLabel(o.enhancement_pct)}</Link></div>
      <label>Təklif edəcəyiniz qiymət<input inputMode="numeric" value={price[o.id] ?? "0"} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setPrice({ ...price, [o.id]: digits(e.target.value) })} /></label>
      {o.bound_to && <label className="item-send-unbind"><input type="checkbox" checked={!!unbind[o.id]} onChange={(e) => setUnbind({ ...unbind, [o.id]: e.target.checked })} /> Məxsusluğu silib göndər (10 Brilliant)</label>}
      <Button className="wap-btn" disabled={busy} onClick={() => send(o.id)}>OK</Button>
    </div>)}
    <Link to="/warrior" search={{ id }} className="wap-btn item-send-back">Geri</Link>
  </GameShell>;
}
