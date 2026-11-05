import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { GameShell } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { supabase } from "@/integrations/supabase/client";
import { levelTotalExp } from "@/lib/level";

const battleQuery = (id: string) => queryOptions({
  queryKey: ["battle", id],
  queryFn: async () => {
    const { data, error } = await supabase.from("mob_battles").select("*, game_mobs(name,level)").eq("id", id).maybeSingle();
    if (error) throw error;
    if (data?.drop_item) { const { data: it } = await supabase.from("game_items").select("name,icon_url").eq("id", data.drop_item).maybeSingle(); return { ...data, drop: it }; }
    return data ? { ...data, drop: null } : data;
  },
});

export const Route = createFileRoute("/_authenticated/battle/$id")({
  loader: async ({ context, params }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(battleQuery(params.id))]); },
  head: () => gameHead("Döyüş", "Mobla döyüş raundları."), component: Battle,
});

const attacks = ["Başdan", "Sineden", "Gövdeden", "Ayaqdan"];
const defends = ["Baş ve Sine", "Sine ve Gövde", "Gövde ve Ayaq", "Ayaq ve Baş"];
type Round = { round: number; lines: string[] };

function Battle() {
  const { user } = Route.useRouteContext();
  const { id } = Route.useParams();
  const { data: p } = useSuspenseQuery(profileQuery(user.id));
  const { data: b } = useSuspenseQuery(battleQuery(id));
  const cache = useQueryClient();
  const [att, setAtt] = useState(0); const [def, setDef] = useState(0);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  if (!b) return <GameShell userId={user.id}><p className="game-inset">Döyüş tapılmadı.</p></GameShell>;
  const mob = b.game_mobs as { name: string; level: number } | null;
  const last = ((b.log as Round[]) ?? [])[0];
  const finalHit = last?.lines[0]?.match(/ vurdu (Başa|Sinəyə|Gövdəyə|Ayağa)(?: (\d+)(\(krit\))?)?/);
  const finalHitText = finalHit?.[1]
    ? `Sən ${finalHit[1].toLocaleLowerCase("az")} ${finalHit[2] ? `${finalHit[2]} zərbə vurdun${finalHit[3] ? " (krit)" : ""}.` : last?.lines[0]?.endsWith("yayındı") ? "vurdun, mob yayındı." : "vurdun, zərbə dəf edildi."}`
    : "";
  async function hit() {
    setBusy(true); setMsg("");
    const { error } = await supabase.rpc("mob_battle_hit", { _id: id, _attack: att, _defend: def });
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    await cache.invalidateQueries({ queryKey: ["battle", id] });
    await cache.invalidateQueries({ queryKey: ["profile", user.id] });
    await cache.invalidateQueries({ queryKey: ["arena"] });
  }
  return <GameShell userId={user.id}>
    <div className="game-battle">
      {b.status === "active" && <>
      <div className="game-battle-box"><Link to="/warrior" className="game-battle-nick">{p.login}</Link> [{p.level}]({b.player_hp}/{b.player_max})</div>
      {last?.lines[0] && <div className="game-battle-last">{last.lines[0]}</div>}
      <div className="game-battle-vs">vs</div>
      <div className="game-battle-box"><b>{mob?.name} [{mob?.level}]</b>({b.mob_hp}/{b.mob_max})</div>
      {last?.lines[1] && <div className="game-battle-last">{last.lines[1]}</div>}
      </>}
      {b.status === "active" ? <>
        <div className="game-battle-round">Raund: {b.round}</div>
        <b>Hucum:</b>
        <select className="game-battle-select" value={att} onChange={(e) => setAtt(Number(e.target.value))}>{attacks.map((t, i) => <option key={t} value={i}>{t}</option>)}</select>
        <b>Müdafie:</b>
        <select className="game-battle-select" value={def} onChange={(e) => setDef(Number(e.target.value))}>{defends.map((t, i) => <option key={t} value={i}>{t}</option>)}</select>
        <button type="button" className="game-mob-attack" disabled={busy} onClick={hit}>Vur</button>
      </> : <div className="game-battle-result">
        {b.status === "won" ? <><div className="game-battle-win">Təbriklər! Siz qalib gəldiniz!</div>{finalHitText && <div>{finalHitText}</div>}<div className="game-battle-win">Qazandınız: +16 təcrübə, +10 qızıl</div>{b.drop && <div className="game-battle-drop">{b.drop.icon_url && <span className={`rarity-frame ${b.drop_rarity === "green" ? "rarity-green" : "rarity-blue"}`}><img src={b.drop.icon_url} alt="" /></span>} <b className={b.drop_rarity === "green" ? "rarity-text-green" : "rarity-text-blue"}>{b.drop.name}</b> ({b.drop_rarity === "green" ? "Yaşıl" : "Göy"}) eşya çantasına göndərildi.</div>}{b.drop_note && <div>{b.drop_note}</div>}{p.exp >= levelTotalExp(p.level) && p.exp - 16 < levelTotalExp(p.level) && p.level > 1 && <div className="game-battle-win">Təbriklər! Siz {p.level} səviyyəyə keçdiniz!</div>}</>
          : b.status === "lost" ? <div className="game-battle-lose">Siz məğlub oldunuz!</div> : <b>Heç-heçə!</b>}
        {b.status !== "won" && finalHitText && <div>{finalHitText}</div>}
        <div><Link to="/game">Ana səhifə</Link> | <Link to="/mobs">Vehşi Moblar</Link></div>
      </div>}
      {msg && <p role="status" className="game-flash">{msg}</p>}
      <div className="wap-divider" />
      {b.status === "active" && <i className="game-battle-hint">Qalib geldiyiniz halda tecrübe,Qızıl ve eşya qazanmaq şansınız var.</i>}
    </div>
  </GameShell>;
}
