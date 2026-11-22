import { isVip } from "@/lib/vip-rules";
import { PlayerName } from "@/components/player-name";
import { positionLabel, positionClass } from "@/lib/player-position";
import { createFileRoute, Link } from "@tanstack/react-router";
import dostIcon from "@/assets/dost.png.asset.json";
import giftsIcon from "@/assets/gifts-icon.png.asset.json";
import iqnorIcon from "@/assets/iqnor.png.asset.json";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import sendIcon from "@/assets/send.png.asset.json";
import { Button } from "@/components/ui/button";
import vipV from "@/assets/vip-v.png.asset.json";
import vipMedal from "@/assets/vip-medal.png.asset.json";
import { GameShell, GameRow } from "@/components/game-shell";
import { profileQuery, gameHead, presenceQuery } from "@/lib/game-data";
import { itemSlots, rarityClass, rarityText, ownedItemsQuery, totalStats, equippedPct, type ItemSlot } from "@/lib/items-data";
import { CharacterFigure } from "@/components/character-figure";
import { gameAssets as a } from "@/lib/game-assets";
import { supabase } from "@/integrations/supabase/client";
import { levelTotalExp } from "@/lib/level";
import { potionEffectsQuery } from "@/lib/consumables-data";
import { activeEffects, applyPotions } from "@/lib/consumable-rules";
import { RarityIcon } from "@/components/rarity-icon";
import { statIcons as si } from "@/lib/stat-icons";
import { avatarsQuery, giftsQuery } from "@/lib/visual-products-data";
import { membershipQuery } from "@/lib/clans-data";
import { useQuery } from "@tanstack/react-query";
import { violationsQuery } from "@/lib/moderation-data";
import { playerMedalsQuery } from "@/lib/medals-data";
import { banScopeLabel, banDurationLabel } from "@/lib/moderation-rules";
import { ProfileCombatStatus } from "@/components/profile-combat-status";

export const Route = createFileRoute("/_authenticated/warrior")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { id?: string } => typeof s["id"] === "string" && /^[0-9a-f-]{36}$/i.test(s["id"]) ? { id: s["id"] } : {},
  loaderDeps: ({ search }) => ({ id: search.id }),
  loader: async ({ context, deps }) => { const id = deps.id ?? context.user.id; await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(profileQuery(id)), context.queryClient.ensureQueryData(ownedItemsQuery(id)), context.queryClient.ensureQueryData(presenceQuery(id)), context.queryClient.ensureQueryData(potionEffectsQuery(id)), context.queryClient.ensureQueryData(avatarsQuery), context.queryClient.ensureQueryData(giftsQuery(id)), context.queryClient.ensureQueryData(violationsQuery(id)), context.queryClient.ensureQueryData(playerMedalsQuery(id))]); },
  head: () => gameHead("Menim Döyüşçüm", "Döyüşçünün parametrləri, anketi və təchizatı."), component: Warrior,
});
function Warrior() {
  const { user } = Route.useRouteContext(); const { id } = Route.useSearch(); const target = id ?? user.id;
  const { data: dragonGroup } = useQuery<string | null>({ queryKey: ["dragon-access", user.id], enabled: false });
  const { data: membership } = useQuery(membershipQuery(target));
  const { data: base } = useSuspenseQuery(profileQuery(target)); const { data: owned } = useSuspenseQuery(ownedItemsQuery(target));
  const { data: caller } = useSuspenseQuery(profileQuery(user.id));
  const { data: pres } = useSuspenseQuery(presenceQuery(target));
  const { data: violations } = useSuspenseQuery(violationsQuery(target));
  const { data: medals } = useSuspenseQuery(playerMedalsQuery(target));
  const { data: avatars } = useSuspenseQuery(avatarsQuery); const avatar = avatars.find(a => a.user_id === target);
  const { data: gifts } = useSuspenseQuery(giftsQuery(target));
  const { data: effects } = useSuspenseQuery(potionEffectsQuery(target)); const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const active = activeEffects(effects, now); const boost = (stat: string) => active.find(e => e.stat === stat)?.boost_pct ?? 0;
  const worn = owned.filter(o => o.equipped); const p = applyPotions(totalStats(base, worn), effects, now);
  const cache = useQueryClient(); const [error, setError] = useState(""); const [busy, setBusy] = useState("");
  const inSlot = (slot: string) => worn.find(o => o.item.slot === slot);
  const icons = (slots: ItemSlot[]) => slots.map(slot => { const o = inSlot(slot); if (!o?.item.icon_url) return null; return <div className={`game-equipment-square ${rarityClass(o.rarity)}`} key={slot}><RarityIcon src={o.item.icon_url} rarity={o.rarity} alt={o.item.name} /></div>; });
   const pct = equippedPct(worn);
   const stats = [ [si.udar, "Zerbe", `${p.damage_min} - ${p.damage_max}`, "game-damage", boost("damage")], [si.can, "Can", p.hp, "game-health", boost("hp")], [si.zashita, "Mudafie", p.defense, "game-stat", boost("defense")], [si.krit, "Krit", p.crit, "game-stat", pct.crit], [si.antikrit, "Anti Krit", p.anti_crit, "game-stat", pct.anti_crit], [si.uvorot, "Uvorot", p.dodge, "game-stat", pct.dodge], [si.antiuvorot, "Anti Uvorot", p.anti_dodge, "game-stat", pct.anti_dodge] ];
   const potionName: Record<string, [string, string]> = { hp: ["Can Mecunu", "potion-hp"], defense: ["Mudafie Mecunu", "potion-defense"], damage: ["Zerbe Mecunu", "potion-damage"] };
  return <GameShell userId={user.id} dragonReturn={dragonGroup ?? null}>
    <div className="game-character"><div>{icons(["helmet", "armor", "sword", "ring"])}</div><CharacterFigure avatar={avatar?.image_url} layers={worn.map(o => ({ key: o.id, ...o.item }))} /><div>{icons(["amulet", "belt", "gloves", "boots"])}</div></div>
    <div className="game-warrior-name"><PlayerName player={base} />{target !== user.id && <Link to="/mail/$id" params={{ id: target }} className="mail-icon-link"><img src={sendIcon.url} alt="" width={20} height={17} />Mesaj</Link>}{target !== user.id && <Link to="/item-send/$id" params={{ id: target }} className="mail-icon-link">Eşya göndər</Link>}</div>
    <div className="game-section-title">⭐ Esas Melumatlar</div>
    <div className="game-inset game-profile-lines">{isVip(base.vip_until) && <div className="vip-profile-row"><img className="vip-v" src={vipV.url} alt="" />Vip istifadəçi:<img className="vip-medal" src={vipMedal.url} alt="VIP" /></div>}<div><img className="stat-icon" src={si.elave} alt="" />Oyunda mövqeyi:<span className={positionClass(p.side)}>{positionLabel(p.side)}</span></div><div><img className="stat-icon" src={si.clan} alt="" /> {membership ? <>Üzv olduğu klan: <Link to="/clan/$id" params={{ id: membership.clan_id }}>{membership.clans?.name}</Link></> : "Heç bir klana üzv deyil"}</div><ProfileCombatStatus target={target} own={target===user.id} /><div><img className="stat-icon" src={si.level} alt="" /> Merhele: <span className="game-stat">{p.level}</span></div><div><img className="stat-icon" src={si.tec} alt="" /> Tecrübe: <span className="game-stat">{p.exp}({levelTotalExp(p.level + 1)})</span></div><div><img className="stat-icon" src={si.rank} alt="" />Rütbe: <span className="game-stat">{p.rank}</span></div></div>
    <div className="game-section-title">⭐ Parametrleri</div>
    <div className="game-inset game-profile-lines game-parameters">{stats.map(([icon, label, value, cls, pc]) => <div key={label}><img className="stat-icon" src={String(icon)} alt="" /> <span className={cls === "game-stat" && label !== "Mudafie" ? undefined : String(cls)}>{label}: </span><span className={String(cls)}>{value} | ({pc}%)</span></div>)}
    {active.map(e => { const [n, c] = potionName[e.stat] ?? [e.name, "potion-damage"]; return <div key={e.stat}><b className={c}>{n} +</b><b>{e.boost_pct}</b><span className={c}>%</span> ({new Date(Math.max(0, Date.parse(e.expires_at) - now)).toISOString().slice(11,19)})</div>; })}</div>
    {target !== user.id && <div className="game-inset pvp-attack-box"><ProfileCombatStatus target={target} own={false} attackOnly level={caller.level} opponentLevel={base.level} /></div>}
    {medals.length > 0 && <><div className="game-section-title">⭐ Medalları</div><div className="profile-medals">{medals.map(m => m.game_medals && <Link key={m.id} to="/medal/$id" params={{ id: m.id }} aria-label={m.game_medals.name}><img src={m.game_medals.image_url} alt={m.game_medals.name} /></Link>)}</div></>}
    <div className="game-section-title">⭐ Anketi</div>
    <div className="game-inset game-profile-lines"><div>Adı: <span className="game-anket-value">{p.name}</span></div><div>Cinsi: <span className="game-anket-value">{p.gender === "xanim" ? "Xanım" : "Kishi"}</span></div><div>Doğum Tarixi: <span className="game-anket-value">{p.birth_date ? p.birth_date.split("-").reverse().join("-") : "00-00-0000"}</span></div><div>Haqqında: <span className="game-anket-value">{p.about}</span></div></div>
    <GameRow icon={a.city}>Şeheri: {p.login} krallığı</GameRow>
    <details className="game-violations"><summary className="game-row"><img src={si.elave} alt="" /><span>Qayda pozuntuları ({violations.rows.length})</span><span className="game-violations-arrow" aria-hidden="true">›</span></summary><div className="game-violations-content">{violations.rows.length === 0 ? <p>Qayda pozuntusu yoxdur.</p> : violations.rows.map(b => <div className="game-violation" key={b.id}><b>{banScopeLabel(b.scope)} — {banDurationLabel(b.duration_seconds)}</b><p>Səbəb: {b.reason}</p><div>{fmt(b.created_at)} — {fmt(b.until_at)}</div><div className={Date.parse(b.until_at) > violations.serverNow && !b.revoked_at ? "game-vampire-name" : "game-stat"}>{b.revoked_at ? "Administrator tərəfindən açılıb" : Date.parse(b.until_at) > violations.serverNow ? "Ban aktivdir" : "Müddəti bitib"}</div></div>)}</div></details>
    {target !== user.id && <><GameRow icon={dostIcon.url}><a href="#" className="game-row-link" aria-disabled={busy === "friend"} onClick={async e => { e.preventDefault(); if (busy) return; setBusy("friend"); setError(""); const { error: err } = await supabase.rpc("send_friend_request", { _target: target }); setError(err ? err.message : "Dostluq təklifi göndərildi"); setBusy(""); }}>Dostluq gönder</a></GameRow><GameRow icon={iqnorIcon.url}><a href="#" className="game-row-link" aria-disabled={busy === "ignore"} onClick={async e => { e.preventDefault(); if (busy || !window.confirm("İqnor edilsin?")) return; setBusy("ignore"); setError(""); const { error: err } = await supabase.rpc("ignore_player", { _target: target }); setError(err ? err.message : "Döyüşçü iqnor olundu"); setBusy(""); }}>İqnor et</a></GameRow></>}
    <GameRow icon={giftsIcon.url}><Link to="/player-gifts/$id" params={{ id: target }}>Hediyyeler ({gifts.length})</Link></GameRow>
    {gifts.length > 0 && <div className="profile-gift-images">{gifts.map(g => <Link key={g.id} to="/player-gifts/$id" params={{ id: target }} aria-label="Hədiyyələr"><img src={g.image_url} alt="Hədiyyə" width={40} height={40} /></Link>)}</div>}
    <div className="game-equipment-list game-inset">{itemSlots.map(e => { const o = inSlot(e.slot); if (!o) return null; return <div key={e.slot}><strong>•{e.label}: </strong><><Link to="/item/$id" params={{ id: o.item.id }} search={target === user.id ? { own: o.id } : { own: o.id, from: target }} className={`game-item-name ${rarityText(o.rarity)}`}>{o.item.name} [{o.item.level}]</Link> {target === user.id && <Button disabled={busy === o.id} variant="ghost" className="game-text-link" onClick={async () => { setBusy(o.id); setError(""); const { error: err } = await supabase.rpc("unequip_item", { _id: o.id }); if (err) setError(err.message); else await cache.invalidateQueries({ queryKey: ["owned", target] }); setBusy(""); }}>[Çıxart]</Button>}</></div>; })}</div>
    {error && <p role="alert" className="wap-error">{error}</p>}
    {!dragonGroup && <><div className="wap-divider" /><GameRow icon={a.bag}><Link to="/bag">Menim çantam</Link></GameRow><div className="wap-divider" /></>}
    <div className="game-inset game-profile-lines"><div>🔰Rank: <span className="game-stat">{base.rank_points}</span></div><div>⬆️ Qelebeler: <span className="game-stat">{p.wins}</span></div><div>⬇️ Meglubiyyetler: <span className="game-stat">{p.losses}</span></div><div>↪️ Heç-heçeler: <span className="game-stat">{p.draws}</span></div><div>❌ Cemi döyüşler: <span className="game-stat">{p.wins + p.losses + p.draws}</span></div></div>
    <div className="wap-divider" /><div className="game-inset game-profile-lines"><ActivityLines pres={pres} createdAt={base.created_at} /></div>
    {!dragonGroup && <div className="game-profile-bottom"><GameRow icon={a.online}><Link to="/online">Online döyüşçüler</Link></GameRow></div>}
  </GameShell>;
}
const fmt = (iso: string) => new Date(iso).toLocaleString("az-AZ", { timeZone: "Asia/Baku", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
function ActivityLines({ pres, createdAt }: { pres: { last_seen: string; today_date: string; today_seconds: number; online: boolean; server_day: string } | null; createdAt: string }) {
  const online = pres?.online ?? false;
  const today = pres?.server_day;
  const sec = pres && pres.today_date === today ? pres.today_seconds : 0;
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return <>
    <div>{online ? "🟢" : "🔴"} <span className="game-stat">{online ? "Hal hazırda oyundadır" : "Hal hazırda oyunda deyil"}</span></div>
    {sec > 0 ? <div>⏱️ Bu gün aktiv olub: <span className="game-stat">{h > 0 ? `${h} saat ` : ""}{m} dəq</span></div>
      : <div>⏱️ Son giriş: <span className="game-stat">{pres ? fmt(pres.last_seen) : "—"}</span></div>}
    <div>📅 Qeydiyyat tarixi: <span className="game-stat">{fmt(createdAt)}</span></div>
  </>;
}
