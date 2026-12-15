import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { auctionLotQuery, timeLeft } from "@/lib/auction-data";
import { rarityClass, rarityText, statPctOf, tacticalKeys, type TacticalKey } from "@/lib/items-data";
import { enhancedStat } from "@/lib/consumable-rules";
import { RarityIcon } from "@/components/rarity-icon";
import { supabase } from "@/integrations/supabase/client";
import { gameAssets as a } from "@/lib/game-assets";
import { PlayerName } from "@/components/player-name";

export const Route = createFileRoute("/_authenticated/auction_/$id")({
  staticData: { sitemap: false },
  loader: async ({ context, params }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(auctionLotQuery(params.id))]); },
  head: () => gameHead("Auksion eşyası", "Auksiondakı eşyanın göstəriciləri və təklif."), component: Lot,
});

const labels: Record<TacticalKey, string> = { crit: "Krit", anti_crit: "Anti Krit", dodge: "Uvorot", anti_dodge: "Anti Uvorot" };

function Lot() {
  const { user } = Route.useRouteContext(); const { id } = Route.useParams(); const cache = useQueryClient();
  const { data } = useSuspenseQuery(auctionLotQuery(id));
  const [amount, setAmount] = useState(""); const [confirm, setConfirm] = useState(false); const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const footer = <><div className="wap-divider" /><GameRow icon={a.auction}><Link to="/auction">Auksion mərkəzi</Link></GameRow><GameRow><Link to="/game">Menu</Link></GameRow></>;
  if (!data) return <GameShell userId={user.id}><p className="game-inset">Eşya tapılmadı.</p>{footer}</GameShell>;
  const { lot, item, owned, consumable } = data;
  const refresh = () => Promise.all([cache.invalidateQueries({ queryKey: ["auction"] }), cache.invalidateQueries({ queryKey: ["auction-lot", id] }), cache.invalidateQueries({ queryKey: ["profile", user.id] }), cache.invalidateQueries({ queryKey: ["owned", user.id] }), cache.invalidateQueries({ queryKey: ["consumables-owned", user.id] }), cache.invalidateQueries({ queryKey: ["sysmsg", user.id] })]);
  async function run(fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string) {
    if (busy) return; setBusy(true); setErr("");
    const { error } = await fn(); setBusy(false); setConfirm(false);
    if (error) { setErr(error.message); return; }
    await refresh(); setMsg(ok);
  }
  if (msg) return <GameShell userId={user.id}><div role="status" className="game-flash-ok">✔ {msg}</div>{footer}</GameShell>;
  if (confirm) return <GameShell userId={user.id}>
    <div className="game-inset">Siz göstərilmiş vaxtdan qabaq bu əşyanı almaq isteyirsiz?</div>
    <div className="game-confirm"><Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run(() => supabase.rpc("auction_buyout", { _lot: lot.id }), "Əməliyyat uğurla yerinə yetirildi.")}>Bəli</Button>{" | "}<Button variant="ghost" className="game-text-link" onClick={() => setConfirm(false)}>Xeyir</Button></div>
    {footer}
  </GameShell>;
  const rs = (owned?.stats ?? null) as Record<string, unknown> | null;
  const pct = owned?.enhancement_pct ?? 0;
  const prim = (k: "damage_min" | "damage_max" | "hp" | "defense") => item ? enhancedStat(rs && typeof rs[k] === "number" ? Number(rs[k]) : item[k], pct, owned?.enhancement_steps) : 0;
  const tac = (k: TacticalKey) => item ? (rs && typeof rs[k] === "number" ? Number(rs[k]) : item[k]) : 0;
  const active = lot.status === "active" && new Date(lot.expires_at).getTime() > Date.now();
  const mine = lot.seller_id === user.id;
  return <GameShell userId={user.id}>
    <div className="game-item-head">
      {lot.kind === "item" ? <span className={`rarity-frame ${rarityClass(lot.rarity)}`}><RarityIcon src={lot.icon_url} rarity={lot.rarity} alt="" /></span> : lot.icon_url ? <img src={lot.icon_url} alt="" /> : null}
      <div>
        <div><b>Ad:</b> <span className={rarityText(lot.rarity)}>{lot.name}</span></div>
        {owned && <div><b>İd nömresi:</b> [{owned.item_no}]</div>}
        {item && <div><b>Merhele:</b> {item.level}</div>}
        {consumable && <div><b>Tip:</b> {consumable.kind === "stone" ? "Çekic" : "Məcun"}</div>}
      </div>
    </div>
    <div className="game-item-block">
      <div><b>Satıcı:</b> <PlayerName id={lot.seller_id}>{data.seller}</PlayerName></div>
      {pct > 0 && <div><b>Güclendirilibdir:</b> +{owned?.enhancement_count} ({pct}%)</div>}
    </div>
    <div className="wap-divider" />
    {item && <><div className="wap-title">Eşyanın göstericileri</div><div className="game-item-block">
      {["sword","ring"].includes(item.slot) && <><div><b>Zərbə (min):</b> +{prim("damage_min")}</div><div><b>Zərbə (max):</b> +{prim("damage_max")}</div></>}
      <div><b>Can:</b> +{prim("hp")}</div>
      <div><b>Müdafie:</b> +{prim("defense")}</div>
      {tacticalKeys.map((k) => <div key={k}><b>{labels[k]}:</b> +{tac(k)}<span className="game-stat"> | ({rs ? statPctOf(rs, k) : 0}%)</span></div>)}
    </div><div className="wap-divider" /></>}
    {consumable && <><div className="game-item-block"><div><b>Haqqında:</b> {consumable.description}</div><div><b>Artırma:</b> {consumable.boost_pct}%</div>{consumable.kind === "stone" ? <div><b>Uğur şansı:</b> {consumable.success_pct}%</div> : consumable.potion_stat === "heal" ? null : <div><b>Müddət:</b> 3 saat</div>}</div><div className="wap-divider" /></>}
    <div className="game-item-block">
      <div><b>Qiymət:</b> {lot.min_price} - {lot.max_price} Qızıl</div>
      <div><b>Cari təklif:</b> {lot.bid > 0 ? <>{lot.bid} Qızıl (<PlayerName id={lot.bidder_id ?? undefined}>{data.bidder}</PlayerName>)</> : "yoxdur"}</div>
      <div><b>Qalıb:</b> {timeLeft(lot.expires_at)}</div>
    </div>
    {err && <div role="alert" className="game-flash">{err}</div>}
    {active && !mine && <div className="game-item-block auction-form">
      <label>Təklifiniz:<br /><input inputMode="numeric" placeholder={String(Math.max(lot.min_price, lot.bid + 1))} value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 9))} /></label>
      <Button className="wap-btn" disabled={busy || !amount} onClick={() => run(() => supabase.rpc("auction_bid", { _lot: lot.id, _amount: Number(amount) }), "Təklifiniz qəbul olundu.")}>OK</Button>
      <div><Button variant="ghost" className="game-text-link bonus-link" onClick={() => setConfirm(true)}>{lot.max_price} qızıla dərhal al</Button></div>
    </div>}
    {footer}
  </GameShell>;
}
