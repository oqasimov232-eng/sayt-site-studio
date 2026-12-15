import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { ListPager, pageSlice } from "@/components/list-pager";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { RarityIcon } from "@/components/rarity-icon";
import { gameHead, profileQuery } from "@/lib/game-data";
import { ownedItemsQuery, ownedStat, enhancementLabel, rarityText, rarityClass } from "@/lib/items-data";
import { ownedConsumablesQuery } from "@/lib/consumables-data";
import { strengthenItem, strengthenWithItem } from "@/lib/consumables.functions";
import { enhancedStat, enhancementSteps, canEnhance, forgeSuccessChance, forgeTransferPct } from "@/lib/consumable-rules";
import smith from "@/assets/forge-smith.png.asset.json";
import { PlayerName } from "@/components/player-name";
export const Route = createFileRoute("/_authenticated/blacksmith")({
  staticData: { sitemap: false }, loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(ownedItemsQuery(context.user.id)), context.queryClient.ensureQueryData(ownedConsumablesQuery(context.user.id))]); }, head: () => gameHead("Dəmirçixana", "CLAN.AZ əşyalarının almaz və gücləndirilmiş əşya ilə gücləndirilməsi."), component: Forge });
function Forge() {
  const { user } = Route.useRouteContext(); const { data: p } = useSuspenseQuery(profileQuery(user.id)); const { data: items } = useSuspenseQuery(ownedItemsQuery(user.id)); const { data: consumables } = useSuspenseQuery(ownedConsumablesQuery(user.id));
  const [itemId, setItem] = useState(""); const [stoneId, setStone] = useState(""); const [donorId, setDonor] = useState(""); const [stage, setStage] = useState<"items" | "item-ok" | "stones" | "stone-ok" | "donors" | "preview" | "result">("items"); const [busy, setBusy] = useState(false); const flight = useRef(false); const [bsPage, setBsPage] = useState(0); const [error, setError] = useState(""); const [result, setResult] = useState<{ success: boolean; added_pct: number; total_pct: number } | null>(null);
  const item = items.find(i => i.id === itemId && !i.equipped); const stone = consumables.find(s => s.id === stoneId && s.kind === "stone")?.item;
  const stones = consumables.filter(s => s.kind === "stone" && s.item?.kind === "stone"); const cache = useQueryClient(); const forge = useServerFn(strengthenItem); const transfer = useServerFn(strengthenWithItem);
  const donors = items.filter(i => !i.equipped && i.id !== itemId && forgeTransferPct(i.enhancement_pct ?? 0) > 0);
  const donor = donors.find(i => i.id === donorId); const boost = donor ? forgeTransferPct(donor.enhancement_pct ?? 0) : stone?.boost_pct ?? 0;
  function reset() { if (flight.current) return; setStage("items"); setItem(""); setStone(""); setDonor(""); setResult(null); setError(""); setBsPage(0); }
  async function strengthen() {
    if (!item || (!stone && !donor) || flight.current || !canEnhance(item.enhancement_pct ?? 0, boost)) return;
    flight.current = true; setBusy(true); setError("");
    try {
      const r = donor ? await transfer({ data: { item: itemId, donor: donor.id } }) : await forge({ data: { item: itemId, stone: stoneId } });
      setResult(r); setStage("result");
      if (donor) cache.setQueryData(ownedItemsQuery(user.id).queryKey, items.filter(i => i.id !== donor.id).map(i => i.id === itemId ? { ...i, enhancement_pct: r.total_pct, enhancement_steps: [...enhancementSteps(i.enhancement_pct ?? 0, i.enhancement_steps), boost], enhancement_count: (i.enhancement_count ?? 0) + 1 } : i));
      void Promise.all([cache.invalidateQueries({ queryKey: ["profile", user.id] }), cache.invalidateQueries({ queryKey: ["owned", user.id] }), cache.invalidateQueries({ queryKey: ["item-owned", itemId] }), cache.invalidateQueries({ queryKey: ["item-owned", donorId] }), cache.invalidateQueries({ queryKey: ["consumables-owned", user.id] })]).catch(() => {});
    } catch (e) { setError(e instanceof Error ? e.message : "Əməliyyat alınmadı"); } finally { flight.current = false; setBusy(false); }
  }
  const greeting = <div className="forge-greeting"><img src={smith.url} alt="Dəmirçi" /><p>Salam <PlayerName player={p}>{p.login}</PlayerName>, əşyanızı almaz və ya gücləndirilmiş başqa əşya ilə gücləndirə bilərəm. İlk öncə gücləndiriləcək əşyanı seçin.</p></div>;
  return <GameShell userId={user.id}>
    {stage === "items" && <>{greeting}<div className="forge-count">Eşyaların sayı: {items.filter(i => !i.equipped).length}</div>{pageSlice(items.filter(i => !i.equipped), bsPage).map(i => <div className="game-bag-box" key={i.id}><span className={`rarity-frame ${rarityClass(i.rarity)}`}><RarityIcon src={i.item.icon_url} rarity={i.rarity} alt="" /></span><div><span className={rarityText(i.rarity)}>{i.item.name}{enhancementLabel(i.enhancement_pct)}</span><div><Button variant="ghost" className="game-text-link bonus-link" onClick={() => { setItem(i.id); setStage("item-ok"); setBsPage(0); }}>Güclendir</Button></div></div></div>)}{!items.some(i => !i.equipped) && <p className="game-item-block">Çantanızda eşya yoxdur.</p>}<ListPager total={items.filter(i => !i.equipped).length} page={bsPage} onPage={setBsPage} /></>}
    {stage === "item-ok" && <><div className="forge-success" role="status">Güclendirilecek eşya seçildi</div><GameRow><Button variant="ghost" className="game-text-link bonus-link" onClick={() => { setDonor(""); setBsPage(0); setStage("stones"); }}>Almaz ilə gücləndir</Button></GameRow><GameRow><Button variant="ghost" className="game-text-link bonus-link" onClick={() => { setStone(""); setBsPage(0); setStage("donors"); }}>Əşya ilə gücləndir</Button></GameRow></>}
    {stage === "donors" && <>{donors.length ? <>{pageSlice(donors, bsPage).map(d => <div className="game-bag-box" key={d.id}><span className={`rarity-frame ${rarityClass(d.rarity)}`}><RarityIcon src={d.item.icon_url} rarity={d.rarity} alt="" /></span><div><span className={rarityText(d.rarity)}>{d.item.name}{enhancementLabel(d.enhancement_pct)}</span><div>Ötürüləcək güc: +{forgeTransferPct(d.enhancement_pct ?? 0)}%</div><Button variant="ghost" className="game-text-link bonus-link" onClick={() => { setDonor(d.id); setStage("preview"); }}>Seç</Button></div></div>)}<ListPager total={donors.length} page={bsPage} onPage={setBsPage} /></> : <p className="game-item-block">Çantanızda güc ötürülməsinə uyğun əşya yoxdur.</p>}</>}
    {stage === "stones" && <>{greeting}{stones.length ? <>{pageSlice(stones, bsPage).map(s => <div className="game-bag-box" key={s.id}>{s.item?.icon_url && <img src={s.item.icon_url} alt="" />}<div>{s.item?.name}<div><Button variant="ghost" className="game-text-link bonus-link" onClick={() => { setStone(s.id); setStage("stone-ok"); }}>Seç</Button></div></div></div>)}<ListPager total={stones.length} page={bsPage} onPage={setBsPage} /></> : <p className="game-item-block">Sizin çantanızda qiymetli daş yoxdur!</p>}</>}
    {stage === "stone-ok" && <><div className="forge-success" role="status">İstifade olunacaq daş seçildi</div><Button variant="ghost" className="game-text-link bonus-link" onClick={() => setStage("preview")}>✔ OK</Button></>}
    {stage === "preview" && item && (stone || donor) && <><div className="forge-greeting"><img src={smith.url} alt="Dəmirçi" /><p>{item.item.name} əşyasına +{boost}% güc əlavə olunacaq. Haqq: {item.item.price_gold} Qızıl.</p></div>
      {donor ? <><div className="game-bag-box"><span className={`rarity-frame ${rarityClass(donor.rarity)}`}><RarityIcon src={donor.item.icon_url} rarity={donor.rarity} alt="" /></span><div>{donor.item.name}{enhancementLabel(donor.enhancement_pct)}<div>Uğurlu olma şansı: 100%</div></div></div><p className="wap-error">{donor.item.name} birdəfəlik silinəcək. Ötürülən güc: {donor.enhancement_pct}% × 40% = +{boost}%.</p></> : stone && <div className="game-bag-box">{stone.icon_url && <img src={stone.icon_url} alt="" />}<div>{stone.name}<div>{stone.description}</div><div>Uğurlu olma şansı: {forgeSuccessChance(stone.name, stone.success_pct, item.enhancement_count ?? 0)}%</div></div></div>}
      <div className="game-bag-box"><span className={`rarity-frame ${rarityClass(item.rarity)}`}><RarityIcon src={item.item.icon_url} rarity={item.rarity} alt="" /></span><div><b>{item.item.name}</b>{([['damage_min', 'Mini.zerbe'], ['damage_max', 'Maks.zerbe'], ['hp', 'Can'], ['defense', 'Mudafie']] as const).filter(([key]) => !key.startsWith('damage') || ['sword', 'ring'].includes(item.item.slot)).map(([key, label]) => { const before = ownedStat(item, key); const after = enhancedStat(item.stats?.[key] ?? item.item[key], (item.enhancement_pct ?? 0) + boost, [...enhancementSteps(item.enhancement_pct ?? 0, item.enhancement_steps), boost]); return <div key={key}>{label}: {before} <span className="game-player-name">+ {after - before}</span></div>; })}<div>Status: {item.enhancement_pct ? `+${item.enhancement_pct}%` : 'Güclendirilmeyib!'}</div></div></div>
      <div className="game-item-block"><div>Teleb olunan Brilliant: 0</div><div>Teleb olunan qızıl: {item.item.price_gold}</div></div>
      {!canEnhance(item.enhancement_pct ?? 0, boost) && <p className="wap-error">Əşya maksimum 120% gücləndirilə bilər. Əşya və qızıl xərclənməyəcək.</p>}
      {p.gold < item.item.price_gold && <p className="wap-error">Qızıl kifayət etmir.</p>}
      <Button className="wap-btn" disabled={busy || p.gold < item.item.price_gold || !canEnhance(item.enhancement_pct ?? 0, boost)} onClick={strengthen}>{donor ? "Əşyanı sil və gücləndir" : "Eşyanı güclendir"}</Button>
    </>}
    {stage === "result" && result && <><div role="status" className={result.success ? "forge-success" : "game-flash"}>{result.success ? `Qeyd edilen eşya ${result.added_pct} faiz güclendirildi. Tebrikler!` : "Gücləndirmə uğursuz oldu. Əşya ilkin vəziyyətinə qayıtdı."}</div><Button variant="ghost" className="game-text-link bonus-link" onClick={reset}>✔ Demirçi</Button></>}
    {error && <p className="wap-error" role="alert">{error}</p>}
    {stage !== "items" && stage !== "result" && <div className="game-item-back"><Button className="wap-btn" disabled={busy} onClick={reset}>Geri</Button></div>}
    <div className="wap-divider" /><GameRow><Link to="/bag">Eşya çantası</Link></GameRow><GameRow><Link to="/shop">Merkez dükan</Link></GameRow>
  </GameShell>;
}