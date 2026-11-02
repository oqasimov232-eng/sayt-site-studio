import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { profileQuery, equipmentQuery, equipmentSlots, gameHead } from "@/lib/game-data";
import { gameAssets as a } from "@/lib/game-assets";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/warrior")({
  validateSearch: (s: Record<string, unknown>): { id?: string } => typeof s["id"] === "string" && /^[0-9a-f-]{36}$/i.test(s["id"]) ? { id: s["id"] } : {},
  loaderDeps: ({ search }) => ({ id: search.id }),
  loader: async ({ context, deps }) => { const id = deps.id ?? context.user.id; await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(profileQuery(id)), context.queryClient.ensureQueryData(equipmentQuery(id))]); },
  head: () => gameHead("Menim Döyüşçüm", "Döyüşçünün parametrləri, anketi və təchizatı."), component: Warrior,
});
function Warrior() {
  const { user } = Route.useRouteContext(); const { id } = Route.useSearch(); const target = id ?? user.id;
  const { data: p } = useSuspenseQuery(profileQuery(target)); const { data: equipment } = useSuspenseQuery(equipmentQuery(target));
  const cache = useQueryClient(); const [error, setError] = useState(""); const [busy, setBusy] = useState("");
  const equipped = (slot: string) => equipment.find(e => e.slot === slot)?.equipped ?? true;
  const icons = (slots: ("helmet" | "armor" | "sword" | "amulet" | "belt" | "gloves" | "boots")[]) => slots.map(slot => <div className="game-equipment-square" key={slot}>{equipped(slot) && <img src={a[slot]} alt={equipmentSlots.find(e => e.slot === slot)?.item} />}</div>);
   const stats = [ ["👊", "Zerbe", `${p.damage_min} - ${p.damage_max}`, "game-damage"], ["❤️", "Can", p.hp, "game-health"], ["🛡️", "Mudafie", p.defense, "game-stat"], ["🟠", "Krit", p.crit, "game-stat"], ["🟢", "Anti Krit", p.anti_crit, "game-stat"], ["⚪", "Uvorot", p.dodge, "game-stat"], ["🔴", "Anti Uvorot", p.anti_dodge, "game-stat"] ];
  return <GameShell userId={user.id}>
    <div className="game-character"><div>{icons(["helmet", "armor", "sword"])}</div><img className="game-character-image" src={a.character} alt="Döyüşçü" /><div>{icons(["amulet", "belt", "gloves", "boots"])}</div></div>
    <div className="game-warrior-name"><span className={p.side === "vampir" ? "game-vampire-name" : "game-player-name"}>{p.login} [{p.level}]</span></div>
    <div className="game-section-title">⭐ Esas Melumatlar</div>
    <div className="game-inset game-profile-lines"><div>⚔️Oyunda mövqeyi:<span className="game-player-name">{p.side === "vampir" ? "Vampir" : "İnsan"}</span></div><div>🟣 Heç bir klana üzv deyil</div><div>🛡️ Status: <span className="game-stat">Qalxan 00:00</span></div><div>⬆️ Merhele: <span className="game-stat">{p.level}</span></div><div>📜 Tecrübe: <span className="game-stat">{p.exp}({512 * p.level})</span></div><div>🔰Rütbe: <span className="game-stat">{p.rank}</span></div></div>
    <div className="game-section-title">⭐ Parametrleri</div>
    <div className="game-inset game-profile-lines game-parameters">{stats.map(([icon, label, value, cls]) => <div key={label}><span>{icon} </span><span className={cls === "game-stat" && label !== "Mudafie" ? undefined : String(cls)}>{label}: </span><span className={String(cls)}>{value} | (0%)</span></div>)}</div>
    <div className="game-section-title">⭐ Anketi</div>
    <div className="game-inset game-profile-lines"><div>Adı: <span className="game-anket-value">{p.name}</span></div><div>Cinsi: <span className="game-anket-value">{p.gender === "xanim" ? "Xanım" : "Kishi"}</span></div><div>Doğum Tarixi: <span className="game-anket-value">{p.birth_date ? p.birth_date.split("-").reverse().join("-") : "00-00-0000"}</span></div><div>Haqqında: <span className="game-anket-value">{p.about}</span></div></div>
    <GameRow icon={a.city}>Şeheri: {p.login} krallığı</GameRow><GameRow icon={a.rules}>Qayda pozuntuları (0)</GameRow>
    <div className="game-equipment-list game-inset">{equipmentSlots.map(e => <div key={e.slot}><strong>•{e.label}: </strong><span className="game-item-name">{e.item} [1]</span> {target === user.id && <Button disabled={busy === e.slot} variant="ghost" className="game-text-link" onClick={async () => { setBusy(e.slot); setError(""); const { error: err } = await supabase.rpc("set_player_equipment", { _slot: e.slot, _equipped: !equipped(e.slot) }); if (err) setError("Təchizat dəyişmədi"); else await cache.invalidateQueries({ queryKey: ["equipment", target] }); setBusy(""); }}>[{equipped(e.slot) ? "Çıxart" : "Geyin"}]</Button>}</div>)}</div>
    {error && <p role="alert" className="wap-error">{error}</p>}
    <div className="wap-divider" /><GameRow icon={a.bag}><Link to="/bag">Menim çantam</Link></GameRow><div className="wap-divider" />
    <div className="game-inset game-profile-lines"><div>🔰Rank: <span className="game-stat">0</span></div><div>⬆️ Qelebeler: <span className="game-stat">{p.wins}</span></div><div>⬇️ Meglubiyyetler: <span className="game-stat">{p.losses}</span></div><div>↪️ Heç-heçeler: <span className="game-stat">{p.draws}</span></div><div>❌ Cemi döyüşler: <span className="game-stat">{p.wins + p.losses + p.draws}</span></div></div>
    <div className="wap-divider" /><div className="game-inset game-profile-lines"><div>🟢 <span className="game-stat">{target === user.id ? "Hal hazırda saytdadır" : "Döyüşçü profili"}</span></div></div>
    <div className="game-profile-bottom"><GameRow icon={a.online}><Link to="/online">Online döyüşçüler</Link></GameRow></div>
  </GameShell>;
}