import { useNavigate } from "@tanstack/react-router";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Suspense, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead } from "@/lib/game-data";
import { rarityClass, rarityText, bagItemsQuery, sellPrice, slotInfo } from "@/lib/items-data";
import { bagUpgradeQuery, useBagUpgrade } from "@/lib/bag-upgrades-data";
import { activeBagCapacity } from "@/lib/bag-rules";
import { supabase } from "@/integrations/supabase/client";
import { enhancementLabel } from "@/lib/items-data";
import { ownedConsumablesQuery, potionEffectsQuery } from "@/lib/consumables-data";
import { consumePotion } from "@/lib/consumables.functions";
import { useServerFn } from "@tanstack/react-start";
import { canDrink } from "@/lib/consumable-rules";
import { GamePagination } from "@/components/game-pagination";
import { BAG_PAGE_SIZE, newestFirst, paginate } from "@/lib/list-rules";
import { RarityIcon } from "@/components/rarity-icon";
import { completeBagSale } from "@/lib/bag-sale";
import { completeBagEquip } from "@/lib/bag-equipment";
import { loadBagPage } from "@/lib/bag-loading";
import { bagItemCountQuery, bagStoneCountQuery, bagPotionCountQuery } from "@/lib/menu-counts";

export const Route = createFileRoute("/_authenticated/bag")({
  staticData: { sitemap: false }, validateSearch: (s: Record<string, unknown>): { view?: "items" | "potions"; page?: number } => { const o: { view?: "items" | "potions"; page?: number } = {}; if (s["view"] === "items" || s["view"] === "potions") o.view = s["view"]; const n = Number(s["page"]); if (Number.isInteger(n) && n > 1) o.page = n; return o; },
  loaderDeps: ({ search }) => ({ view: search.view }),
  loader: ({ context, deps }) => loadBagPage(context.queryClient, context.user.id, deps.view),
  errorComponent: () => <div className="game-inset">Çanta açılmadı. <Link to="/bag" search={{}}>Yenidən aç</Link></div>,
  notFoundComponent: () => <div className="game-inset">Çanta tapılmadı.</div>,
  head: () => gameHead("Eşya Çantası", "Döyüşçünün əşyaları və təchizatı."), component: Bag });

function Bag() {
  const { user } = Route.useRouteContext();
  const { view } = Route.useSearch();
  if (view) return <Suspense fallback={<GameShell userId={user.id}><div className="wap-title">{view === "items" ? "Eşyalar" : "Məcunlar"}</div><GameRow><Link to="/bag" search={{}}>Eşya çantası</Link></GameRow><GameRow><Link to="/warrior" search={{}}>Menim döyüşçüm</Link></GameRow></GameShell>}><BagContents key={view} /></Suspense>;
  return <GameShell userId={user.id}>
    <div className="wap-title">Eşya çantası</div>
    <div className="game-inset game-bag-menu">
      <div><Link className="game-text-link" to="/bag" search={{ view: "items" }}><strong>Eşyalar</strong></Link> <BagItemCount /></div>
      <div><Link className="game-text-link" to="/bag" search={{ view: "potions" }}><strong>Mecunlar</strong></Link> <BagPotionCount /></div>
      <div><Button variant="ghost" className="game-text-link" onClick={() => toast("Digər əşyalar hələ yoxdur")}><strong>Diger</strong></Button> (0/10)</div>
      <div><Link to="/yolka" className="game-text-link"><strong>Yolka bəzəkləri</strong></Link></div>
    </div>
    <div className="wap-divider" /><GameRow><Link to="/warrior" search={{}}>Menim döyüşçüm</Link></GameRow>
  </GameShell>;
}

function BagItemCount() {
  const { user } = Route.useRouteContext();
  const items = useQuery({ ...bagItemCountQuery(user.id), throwOnError: false });
  const stones = useQuery({ ...bagStoneCountQuery(user.id), throwOnError: false });
  const upgrade = useQuery({ ...bagUpgradeQuery(user.id), throwOnError: false });
  if (items.isError || stones.isError || upgrade.isError) return <Button variant="ghost" className="game-text-link" onClick={() => { void items.refetch(); void stones.refetch(); void upgrade.refetch(); }}>Sayı yenilə</Button>;
  if (items.data === undefined || stones.data === undefined || !upgrade.data) return null;
  return <>({items.data + stones.data}/{activeBagCapacity(upgrade.data, upgrade.data.server_now)})</>;
}

function BagPotionCount() {
  const { user } = Route.useRouteContext();
  const count = useQuery({ ...bagPotionCountQuery(user.id), throwOnError: false });
  if (count.isError) return <Button variant="ghost" className="game-text-link" onClick={() => { void count.refetch(); }}>Məcun sayını yenilə</Button>;
  return count.data === undefined ? null : <>({count.data})</>;
}

function BagContents() {
  const { user } = Route.useRouteContext(); const cache = useQueryClient();
  const { capacity: bagCapacity } = useBagUpgrade(user.id);
  const initial = Route.useSearch().view;
  const [view, setViewState] = useState<"menu" | "items" | "potions">(initial ?? "menu");
  // Potions never wait for the item list, and a failed read offers a retry instead of closing the bag.
  const itemsQuery = useQuery({ ...bagItemsQuery(user.id), enabled: view !== "potions", throwOnError: false });
  const consumablesQuery = useQuery({ ...ownedConsumablesQuery(user.id), throwOnError: false });
  const data = itemsQuery.data ?? [];
  const needItems = view !== "potions";
  const listFailed = (consumablesQuery.isError && !consumablesQuery.data) || (needItems && itemsQuery.isError && !itemsQuery.data);
  const listPending = !consumablesQuery.data || (needItems && !itemsQuery.data);
  const navBag = useNavigate();
  const page = Route.useSearch().page ?? 1;
  const setPage = (n: number) => navBag({ to: "/bag", search: { ...(view === "menu" ? {} : { view }), ...(n > 1 ? { page: n } : {}) } });
  const setView = (v: "menu" | "items" | "potions") => { setViewState(v); navBag({ to: "/bag", search: v === "menu" ? {} : { view: v }, replace: true }); };
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(""); const [sell, setSell] = useState<(typeof data)[number] | null>(null);
  const salePending = useRef(false);
  const consumables = consumablesQuery.data ?? [];
  const effectQuery = useQuery({ ...potionEffectsQuery(user.id), enabled: view === "potions", throwOnError: false });
  const effects = effectQuery.data;
  const drink = useServerFn(consumePotion);
  const [sellStone, setSellStone] = useState<(typeof consumables)[number] | null>(null);
  const stones = consumables.filter(c => c.kind === "stone"); const potions = consumables.filter(c => c.kind === "potion");
  const bag = data.filter((o) => !o.equipped);
  const combined = newestFirst([...bag.map(item => ({ ...item, type: "item" as const })), ...stones.map(item => ({ ...item, type: "stone" as const }))]);
  const itemPage = paginate(combined, page, BAG_PAGE_SIZE);
  const potionPage = paginate(potions, page, BAG_PAGE_SIZE);
  async function act(fn: "equip_item" | "sell_item", id: string, ok: string) {
    if (salePending.current) return;
    salePending.current = true;
    setBusy(id);
    try {
      const { error } = await supabase.rpc(fn, { _id: id });
      if (error) { toast(error.message); return; }
      if (fn === "sell_item") {
        completeBagSale(cache, user.id, "item", id);
        setSell(null);
        setMsg(ok);
      } else {
        completeBagEquip(cache, user.id, id);
        setMsg(ok);
      }
    } catch (error) { toast(error instanceof Error ? error.message : "Əməliyyat tamamlanmadı"); }
    finally { salePending.current = false; setBusy(""); }
  }
  async function sellConsumable(id: string) {
    if (salePending.current) return;
    salePending.current = true; setBusy(id);
    try {
      const { error } = await supabase.rpc("sell_consumable", { _id: id });
      if (error) { toast(error.message); return; }
      completeBagSale(cache, user.id, "stone", id);
      setSellStone(null); setMsg("Daş 0 qızıla satıldı.");
    } catch (error) { toast(error instanceof Error ? error.message : "Satış tamamlanmadı"); }
    finally { salePending.current = false; setBusy(""); }
  }
  const footer = <div className="game-bag-footer">
    <div className="wap-divider" />
    {view !== "menu" || msg ? <GameRow><Button variant="ghost" className="game-text-link" onClick={() => { setMsg(""); setView("menu"); }}>Eşya çantası</Button></GameRow> : null}
    <GameRow><Link to="/warrior" search={{}}>Menim döyüşçüm</Link></GameRow>
  </div>;
  if (msg) return <GameShell userId={user.id}>
    <div role="status" className="game-flash-ok">{msg.split("\n").map((line, i) => <div key={i} className={i > 0 ? "wap-error" : undefined}>✔ {line}</div>)}</div>
    <Button className="wap-btn" onClick={() => setMsg("")}>Geri</Button>
    {footer}
  </GameShell>;
  if (sell) return <GameShell userId={user.id}>
    <div className="game-inset">"{sell.item.name}" eşyasını <b>{sellPrice(sell.price_paid, sell.sell_percent)} qızıla</b> satmaq istəyirsiz?</div>
    <div className="game-confirm"><Button className="wap-btn" disabled={busy === sell.id} onClick={() => act("sell_item", sell.id, `Eşya ${sellPrice(sell.price_paid, sell.sell_percent)} qızıla satıldı.`)}>Bəli, sat</Button>
    <Button className="wap-btn" onClick={() => setSell(null)}>Xeyr</Button></div>
    {footer}
  </GameShell>;
  if (sellStone) return <GameShell userId={user.id}>
    <div className="game-inset">"{sellStone.item?.name}" daşını <b>0 qızıla</b> dükana satmaq istəyirsiz?</div>
    <div className="game-confirm"><Button className="wap-btn" disabled={!!busy} onClick={() => sellConsumable(sellStone.id)}>Bəli, sat</Button>
    <Button className="wap-btn" onClick={() => setSellStone(null)}>Xeyr</Button></div>
    {footer}
  </GameShell>;
  if (listFailed || listPending) return <GameShell userId={user.id}>
    <div className="wap-title">{view === "potions" ? "Məcunlar" : view === "items" ? "Eşyalar" : "Eşya çantası"}</div>
    {listFailed && <GameRow>Siyahı açılmadı. <Button variant="ghost" className="game-text-link" onClick={() => { void consumablesQuery.refetch(); if (needItems) void itemsQuery.refetch(); }}>Yenidən aç</Button></GameRow>}
    {footer}
  </GameShell>;
  if (view === "menu") return <GameShell userId={user.id}>
    <div className="wap-title">Eşya çantası</div>
    <div className="game-inset game-bag-menu">
      <div><Button variant="ghost" className="game-text-link" onClick={() => setView("items")}><strong>Eşyalar</strong></Button> ({bag.length + stones.length}/{bagCapacity})</div>
      <div><Button variant="ghost" className="game-text-link" onClick={() => setView("potions")}><strong>Mecunlar</strong></Button> ({potions.length})</div>
      <div><Button variant="ghost" className="game-text-link" onClick={() => toast("Digər əşyalar hələ yoxdur")}><strong>Diger</strong></Button> (0/10)</div>
      <div><Link to="/yolka" className="game-text-link"><strong>Yolka bəzəkləri</strong></Link></div>
    </div>
    {footer}
  </GameShell>;
  if (view === "potions") return <GameShell userId={user.id}><div className="wap-title">Məcunlar</div>{effectQuery.isError && <GameRow><Button variant="ghost" className="game-text-link" onClick={() => { void effectQuery.refetch(); }}>Məcun təsirini yenilə</Button></GameRow>}{potions.length === 0 && <p className="game-item-block">Məcun yoxdur.</p>}{potionPage.rows.map(c => <div className="game-bag-box" key={c.id}>{c.item?.icon_url && <img src={c.item.icon_url} alt="" />}<div><Link className="bonus-link" to="/consumable/$id" params={{ id: c.consumable_id }} search={{ own: c.id }}>{c.item?.name}</Link><div>{c.item?.potion_stat !== "heal" && <><Button variant="ghost" className="game-text-link bonus-link" disabled={!!busy || !effects || effectQuery.isError || !canDrink(c.item?.potion_stat ?? "", effects, Date.now())} onClick={async () => { if (busy) return; setBusy(c.id); try { await drink({ data: { id: c.id } }); await Promise.all([cache.invalidateQueries({ queryKey: ["consumables-owned", user.id] }), cache.invalidateQueries({ queryKey: ["potion-effects", user.id] })]); setMsg("Məcun içildi. Təsir müddəti: 3 saat."); } catch (e) { toast(e instanceof Error ? e.message : "Məcun içilmədi"); } finally { setBusy(""); } }}>İç</Button>{" | "}</>}<Link className="game-text-link" to="/auction-sell" search={{ kind: "consumable", id: c.id }}>Auksiona çıxart</Link></div></div></div>)}<GamePagination classic page={potionPage.page} pages={potionPage.pages} onChange={setPage} />{footer}</GameShell>;
  return <GameShell userId={user.id}>
    <div>Eşyaların sayı: ({bag.length + stones.length}) | Qutunun tutumu: ({bagCapacity})</div>
    {bag.length + stones.length === 0 && <p className="game-inset">Çanta boşdur. <Link to="/shop">Merkez dükan</Link></p>}
    {itemPage.rows.map(entry => { if (entry.type === "stone") { const c = entry; return <div className="game-bag-box" key={c.id}>{c.item?.icon_url && <img src={c.item.icon_url} alt="" />}<div><Link className="game-item-name" to="/consumable/$id" params={{ id: c.consumable_id }} search={{ own: c.id }}>{c.item?.name}</Link><div><Button variant="ghost" className="game-text-link" onClick={() => setSellStone(c)}>Sat</Button>{" | "}<Link className="game-text-link" to="/auction-sell" search={{ kind: "consumable", id: c.id }}>Auksiona çıxart</Link></div></div></div>; } const o = entry; return <div className="game-bag-box" key={o.id}>
      {o.item.icon_url ? <span className={`rarity-frame ${rarityClass(o.rarity)}`}><RarityIcon src={o.item.icon_url} rarity={o.rarity} alt="" /></span> : null}
      <div>
        <Link to="/item/$id" params={{ id: o.item.id }} search={{ own: o.id }} className={`game-item-name ${rarityText(o.rarity)}`}>{o.item.name}{enhancementLabel(o.enhancement_pct)}</Link>
        <div>
          <Button variant="ghost" className="game-text-link" disabled={busy === o.id} onClick={() => act("equip_item", o.id, data.some(x => x.equipped && x.item.slot === o.item.slot) ? "Bu əşyanı geyindiniz.\nÜstünüzdəki əşya çantaya göndərildi." : `Bu ${slotInfo(o.item.slot).label.toLowerCase()} geyindiniz.`)}>Geyin</Button>{" | "}
          <Button variant="ghost" className="game-text-link" disabled={busy === o.id} onClick={() => setSell(o)}>Sat</Button>
        </div>
        {!o.bound_to && <Link className="game-text-link" to="/auction-sell" search={{ kind: "item", id: o.id }}>Auksiona çixart</Link>}
      </div>
    </div>; })}
    <GamePagination classic page={itemPage.page} pages={itemPage.pages} onChange={setPage} />
    {footer}
  </GameShell>;
}
