import { isVip } from "@/lib/vip-rules";
import { PlayerName } from "@/components/player-name";
import { positionLabel, positionClass } from "@/lib/player-position";
import { createFileRoute, Link } from "@tanstack/react-router";
import dostIcon from "@/assets/dost.png.asset.json";
import iqnorIcon from "@/assets/iqnor.png.asset.json";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { Suspense, useState, useEffect } from "react";
import sendIcon from "@/assets/send.png.asset.json";
import { Button } from "@/components/ui/button";
import vipV from "@/assets/vip-v.png.asset.json";
import vipMedal from "@/assets/vip-medal.png.asset.json";
import { GameShell, GameRow } from "@/components/game-shell";
import { profileQuery, gameHead, presenceQuery } from "@/lib/game-data";
import { itemSlots, rarityClass, rarityText, equippedItemsQuery, totalStats, equippedPct, type ItemSlot } from "@/lib/items-data";
import { CharacterFigure } from "@/components/character-figure";
import { gameAssets as a } from "@/lib/game-assets";
import { supabase } from "@/integrations/supabase/client";
import { levelTotalExp } from "@/lib/level";
import { potionEffectsQuery } from "@/lib/consumables-data";
import { activeEffects, applyPotions } from "@/lib/consumable-rules";
import { RarityIcon } from "@/components/rarity-icon";
import { statIcons as si } from "@/lib/stat-icons";
import { playerAvatarQuery, giftsQuery } from "@/lib/visual-products-data";
import { membershipQuery } from "@/lib/clans-data";
import { useQuery } from "@tanstack/react-query";
import { violationsQuery } from "@/lib/moderation-data";
import { playerMedalsQuery } from "@/lib/medals-data";
import { ProfileCombatStatus } from "@/components/profile-combat-status";
import { WarriorActivity, WarriorGifts, WarriorMedals, WarriorMembership, WarriorViolations } from "@/components/warrior-details";
import { NavigationError } from "@/components/navigation-error";
import { myRolesQuery } from "@/lib/staff-data";
import { canModerate } from "@/lib/staff-rules";
import { canShowOwnBag } from "@/lib/game-home";
import { PlayerRankBadge } from "@/components/player-rank-badge";

export const Route = createFileRoute("/_authenticated/warrior")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { id?: string } => typeof s["id"] === "string" && /^[0-9a-f-]{36}$/i.test(s["id"]) ? { id: s["id"] } : {},
  loaderDeps: ({ search }) => ({ id: search.id }),
  loader: async ({ context, deps }) => {
    const id = deps.id ?? context.user.id;
    const cache = context.queryClient;
    await Promise.all([cache.ensureQueryData(profileQuery(context.user.id)), cache.ensureQueryData(profileQuery(id)), cache.ensureQueryData(equippedItemsQuery(id)), cache.ensureQueryData(potionEffectsQuery(id)), cache.ensureQueryData(playerAvatarQuery(id))]);
    // Start secondary reads together without delaying the character and real stats.
    void cache.prefetchQuery(presenceQuery(id));
    void cache.prefetchQuery(giftsQuery(id));
    void cache.prefetchQuery(violationsQuery(id));
    void cache.prefetchQuery(playerMedalsQuery(id));
    void cache.prefetchQuery(membershipQuery(id));
  },
  head: () => gameHead("Menim Döyüşçüm", "Döyüşçünün parametrləri, anketi və təchizatı."), component: Warrior,
  errorComponent: NavigationError,
  notFoundComponent: () => <div role="alert">Döyüşçü tapılmadı.</div>,
});
function Warrior() {
  const { user } = Route.useRouteContext(); const { id } = Route.useSearch(); const target = id ?? user.id;
  const { data: dragonGroup } = useQuery<string | null>({ queryKey: ["dragon-access", user.id], enabled: false });
  const { data: base } = useSuspenseQuery(profileQuery(target)); const { data: owned } = useSuspenseQuery(equippedItemsQuery(target));
  const { data: caller } = useSuspenseQuery(profileQuery(user.id));
  const { data: roles } = useQuery(myRolesQuery(user.id));
  const { data: avatar } = useSuspenseQuery(playerAvatarQuery(target));
  const { data: effects } = useSuspenseQuery(potionEffectsQuery(target)); const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const active = activeEffects(effects, now); const boost = (stat: string) => active.find(e => e.stat === stat)?.boost_pct ?? 0;
  const worn = owned.filter(o => o.equipped); const p = applyPotions(totalStats(base, worn), effects, now);
  const cache = useQueryClient(); const [error, setError] = useState(""); const [busy, setBusy] = useState("");
  const inSlot = (slot: string) => worn.find(o => o.item.slot === slot);
  const icons = (slots: ItemSlot[]) => slots.map(slot => { const o = inSlot(slot); if (!o?.item.icon_url) return null; return <div className={`game-equipment-square ${rarityClass(o.rarity)}`} key={slot}><RarityIcon src={o.item.icon_url} rarity={o.rarity} alt={o.item.name} /></div>; });
   const pct = equippedPct(worn);
   const stats = [ [si.udar, "Zerbe", `${p.damage_min} - ${p.damage_max}`, "game-damage", boost("damage")], [si.can, "Can", p.hp, "game-health", boost("hp")], [si.zashita, "Mudafie", p.defense, "game-stat", boost("defense")], [si.krit, "Krit", p.crit, "game-stat", pct.crit], [si.antikrit, "Anti Krit", p.anti_crit, "game-stat", pct.anti_crit], [si.uvorot, "Uvorot", p.dodge, "game-stat", pct.dodge], [si.antiuvorot, "Anti Uvorot", p.anti_dodge, "game-stat", pct.anti_dodge] ];
   const potionName: Record<string, [string, string]> = { hp: ["Can Mecunu", "potion-hp"], defense: ["Mudafie Mecunu", "potion-defense"], damage: ["Zerbe Mecunu", "potion-damage"], exp: ["Tecrube Mecunu", "potion-exp"] };
  return <GameShell userId={user.id} dragonReturn={dragonGroup ?? null}>
    <div className="game-character"><div>{icons(["helmet", "armor", "sword", "ring"])}</div><CharacterFigure playerId={target} avatar={avatar?.image_url} layers={worn.map(o => ({ key: o.id, ...o.item }))} /><div>{icons(["amulet", "belt", "gloves", "boots"])}</div></div>
    <div className="game-warrior-name"><PlayerName player={base} />{target !== user.id && <Link to="/mail/$id" params={{ id: target }} className="mail-icon-link"><img src={sendIcon.url} alt="" width={20} height={17} />Mesaj</Link>}</div>
    <div className="game-section-title">⭐ Esas Melumatlar</div>
    <div className="game-inset game-profile-lines">{isVip(base.vip_until) && <div className="vip-profile-row"><img className="vip-v" src={vipV.url} alt="" />Vip istifadəçi:<img className="vip-medal" src={vipMedal.url} alt="VIP" /></div>}<div><img className="stat-icon" src={si.elave} alt="" />Oyunda mövqeyi:<span className={positionClass(p.side)}>{positionLabel(p.side)}</span></div><Suspense fallback={<div aria-busy="true">&nbsp;</div>}><WarriorMembership target={target} /></Suspense><ProfileCombatStatus target={target} own={target===user.id} /><div><img className="stat-icon" src={si.level} alt="" /> Merhele: <span className="game-stat">{p.level}</span></div><div><img className="stat-icon" src={si.tec} alt="" /> Tecrübe: <span className="game-stat">{p.exp}({levelTotalExp(p.level + 1)})</span></div><div><img className="stat-icon" src={si.rank} alt="" />Rütbe: <PlayerRankBadge points={base.rank_points} /></div></div>
    <div className="game-section-title">⭐ Parametrleri</div>
    <div className="game-inset game-profile-lines game-parameters">{stats.map(([icon, label, value, cls, pc]) => <div key={label}><img className="stat-icon" src={String(icon)} alt="" /> <span className={cls === "game-stat" && label !== "Mudafie" ? undefined : String(cls)}>{label}: </span><span className={String(cls)}>{value} | ({pc}%)</span></div>)}
    {active.map(e => { const [n, c] = potionName[e.stat] ?? [e.name, "potion-damage"]; return <div key={e.stat}><b className={c}>{n} +</b><b>{e.boost_pct}</b><span className={c}>%</span> ({new Date(Math.max(0, Date.parse(e.expires_at) - now)).toISOString().slice(11,19)})</div>; })}</div>
    {target !== user.id && <div className="pvp-attack-box"><ProfileCombatStatus target={target} own={false} attackOnly level={caller.level} opponentLevel={base.level} /></div>}
    <Suspense fallback={null}><WarriorMedals target={target} /></Suspense>
    <div className="game-section-title">⭐ Anketi</div>
    <div className="game-inset game-profile-lines"><div>Adı: <span className="game-anket-value">{p.name}</span></div><div>Cinsi: <span className="game-anket-value">{p.gender === "xanim" ? "Xanım" : "Kishi"}</span></div><div>Doğum Tarixi: <span className="game-anket-value">{p.birth_date ? p.birth_date.split("-").reverse().join("-") : "00-00-0000"}</span></div><div>Haqqında: <span className="game-anket-value">{p.about}</span></div></div>
    <GameRow icon={a.city}>Şeheri: {p.login} krallığı</GameRow>
    <Suspense fallback={null}><WarriorViolations target={target} /></Suspense>
    {target !== user.id && <><GameRow icon={a.bag}><Link to="/item-send/$id" params={{ id: target }}>Eşya göndər</Link></GameRow><GameRow icon={dostIcon.url}><a href="#" className="game-row-link" aria-disabled={busy === "friend"} onClick={async e => { e.preventDefault(); if (busy) return; setBusy("friend"); setError(""); const { error: err } = await supabase.rpc("send_friend_request", { _target: target }); setError(err ? err.message : "Dostluq təklifi göndərildi"); setBusy(""); }}>Dostluq gönder</a></GameRow><GameRow icon={iqnorIcon.url}><a href="#" className="game-row-link" aria-disabled={busy === "ignore"} onClick={async e => { e.preventDefault(); if (busy || !window.confirm("İqnor edilsin?")) return; setBusy("ignore"); setError(""); const { error: err } = await supabase.rpc("ignore_player", { _target: target }); setError(err ? err.message : "Döyüşçü iqnor olundu"); setBusy(""); }}>İqnor et</a></GameRow></>}
    <Suspense fallback={null}><WarriorGifts target={target} /></Suspense>
    <div className="game-equipment-list game-inset">{itemSlots.map(e => { const o = inSlot(e.slot); if (!o) return null; return <div key={e.slot}><strong>•{e.label}: </strong><><Link to="/item/$id" params={{ id: o.item.id }} search={target === user.id ? { own: o.id } : { own: o.id, from: target }} className={`game-item-name ${rarityText(o.rarity)}`}>{o.item.name} [{o.item.level}]</Link> {target === user.id && <Button disabled={busy === o.id} variant="ghost" className="game-text-link" onClick={async () => { setBusy(o.id); setError(""); const { error: err } = await supabase.rpc("unequip_item", { _id: o.id }); if (err) setError(err.message); else await cache.invalidateQueries({ queryKey: ["owned", target] }); setBusy(""); }}>[Çıxart]</Button>}</></div>; })}</div>
    {target !== user.id && canModerate(roles ?? []) && <><GameRow icon={a.chat}><Link to="/moderator" search={{ player: target, view: "mail" }}>Məktubları oxu</Link></GameRow><GameRow icon={a.rules}><Link to="/moderator" search={{ player: target }}>Ban ver</Link></GameRow></>}
    {error && <p role="alert" className="wap-error">{error}</p>}
    {!dragonGroup && canShowOwnBag(user.id, target) && <><div className="wap-divider h-[9px]!" /><GameRow icon={a.bag}><Link to="/bag">Menim çantam</Link></GameRow><div className="wap-divider h-[9px]!" /></>}
    {target !== user.id && <div className="wap-divider h-[9px]!" />}
    <div className="game-inset game-profile-lines">{[[si.rankPoints, "Rank", base.rank_points], [si.wins, "Qelebeler", p.wins], [si.losses, "Meglubiyyetler", p.losses], [si.draws, "Heç-heçeler", p.draws], [si.battles, "Cemi döyüşler", p.wins + p.losses + p.draws]].map(([icon, label, value]) => <div key={label}><img className="stat-icon" src={String(icon)} alt="" width={16} height={16} loading="lazy" />{label}: <span className="game-stat">{value}</span></div>)}</div>
    <div className="wap-divider h-[9px]!" /><div className="game-inset game-profile-lines"><Suspense fallback={null}><WarriorActivity target={target} createdAt={base.created_at} /></Suspense></div>
    {!dragonGroup && <div className="game-profile-bottom"><GameRow icon={a.online}><Link to="/online">Online döyüşçüler</Link></GameRow></div>}
  </GameShell>;
}
