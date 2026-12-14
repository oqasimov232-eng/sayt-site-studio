import { BattleLine } from "@/components/battle-line";
import { PlayerName } from "@/components/player-name";
import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { GameShell } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { supabase } from "@/integrations/supabase/client";
import { levelTotalExp } from "@/lib/level";
import { Button } from "@/components/ui/button";
import { zombieSeconds } from "@/lib/zombie-rules";
import { mobNameClass } from "@/lib/mob-name";
import { BattleResult } from "@/components/battle-result";
import { refreshBattle } from "@/lib/battle-refresh";
import { BattlePotions } from "@/components/battle-potions";
import { LAB_FOES, type LabFoe } from "@/lib/labyrinth-data";
import { readMobConfirmation } from "@/lib/mob-confirmation.functions";

const battleQuery = (id: string) => queryOptions({
  queryKey: ["battle", id],
  queryFn: async () => {
    const { data, error } = await supabase.from("mob_battles").select("*, game_mobs(name,level)").eq("id", id).maybeSingle();
    if (error) throw error;
    const potion = data?.drop_potion ? (await supabase.from("game_consumables").select("id,name,icon_url").eq("id", data.drop_potion).maybeSingle()).data : null;
    if (data?.drop_item) { const { data: it } = await supabase.from("game_items").select("name,icon_url").eq("id", data.drop_item).maybeSingle(); return { ...data, drop: it, potion }; }
    return data ? { ...data, drop: null, potion } : data;
  },
});

export const Route = createFileRoute("/_authenticated/battle/$id")({
  staticData: { sitemap: false },
  loader: async ({ context, params }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(battleQuery(params.id))]); },
  head: () => gameHead("Döyüş", "Mobla döyüş raundları, nəticə və əldə etdiyiniz mükafatlar."), component: Battle,
});

const attacks = ["Başdan", "Sineden", "Gövdeden", "Ayaqdan"];
const defends = ["Baş ve Sine", "Sine ve Gövde", "Gövde ve Ayaq", "Ayaq ve Baş"];
function critLine(line: string) { return <BattleLine line={line} />; }
type Round = { round: number; lines: string[] };

function Battle() {
  const { user } = Route.useRouteContext();
  const { id } = Route.useParams();
  const { data: p } = useSuspenseQuery(profileQuery(user.id));
  const { data: b } = useSuspenseQuery(battleQuery(id));
  const cache = useQueryClient();
  const [att, setAtt] = useState(0); const [def, setDef] = useState(0);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (b?.castle_origin !== "zombie" || b.status !== "active") return; const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, [b?.castle_origin, b?.status]);
  useEffect(() => {
    if (b?.status !== "won") return;
    // Read after the confirmed victory, independently of the older profile snapshot.
    void cache.fetchQuery({
      queryKey: ["mob-confirmation", user.id], queryFn: () => readMobConfirmation(),
      staleTime: 0,
    }).catch(() => {});
  }, [b?.id, b?.status, cache, user.id]);
  if (!b) return <GameShell userId={user.id}><p className="game-inset">Döyüş tapılmadı.</p></GameShell>;
  const foe = b.castle_origin === "labyrinth" ? b.lab_stats as LabFoe | null : null;
  const mob = foe ?? (b.game_mobs as { name: string; level: number } | null);
  const last = ((b.log as Round[]) ?? [])[0];
  async function hit() {
    if (busy) return;
    setBusy(true); setMsg("");
    try {
      const { error } = await supabase.rpc("mob_battle_hit", { _id: id, _attack: att, _defend: def });
      if (error) { setMsg(error.message); return; }
      setAtt(0); setDef(0); // next round starts from the default choices
      await refreshBattle(cache, id, user.id);
    } catch (error) { setMsg(error instanceof Error ? error.message : "Döyüş yenilənmədi."); }
    finally { setBusy(false); }
  }
  return <GameShell userId={user.id} bare>
    <div className="game-battle">
      {b.status === "active" && <>
      <div className="game-battle-box"><Link to="/warrior" className="game-battle-nick"><PlayerName player={p}>{p.login}</PlayerName></Link> [{p.level}]({b.player_hp}/{b.player_max})</div>
      {last?.lines[0] && <div className="game-battle-last">{critLine(last.lines[0])}</div>}
      <div className="game-battle-vs">vs</div>
      {foe && <img className="lab-battle-foe" src={LAB_FOES[foe.kind] ?? LAB_FOES[0]} alt="" width={120} height={120} />}
      <div className="game-battle-box"><b className={mobNameClass(mob?.name)}>{mob?.name} [{mob?.level}]</b>({b.mob_hp}/{b.mob_max})</div>
      {last?.lines[1] && <div className="game-battle-last">{critLine(last.lines[1])}</div>}
      </>}
      {b.status === "active" ? <>
        {b.castle_origin === "zombie" && <div>Zerbe atmaq üçün {zombieSeconds(b.zombie_hit_deadline, now)} san. vaxtınız var!</div>}
        <div className="game-battle-round">Raund: {b.round}</div>
        <b>Hucum:</b>
        <select className="game-battle-select" value={att} onChange={(e) => setAtt(Number(e.target.value))}>{attacks.map((t, i) => <option key={t} value={i}>{t}</option>)}</select>
        <b>Müdafie:</b>
        <select className="game-battle-select" value={def} onChange={(e) => setDef(Number(e.target.value))}>{defends.map((t, i) => <option key={t} value={i}>{t}</option>)}</select>
        <Button type="button" className="game-mob-attack" disabled={busy} onClick={hit}>Vur</Button>
      </> : <BattleResult key={b.id} battle={b} potion={b.potion} lines={last?.lines ?? []} castleReturn={b.castle_origin === "light" || b.castle_origin === "big" || b.castle_origin === "zombie" || b.castle_origin === "labyrinth" ? b.castle_origin : null} {...(b.castle_origin === "light" && b.castle_coordinate !== null ? { castleMovement: { userId: user.id, coordinate: b.castle_coordinate } } : {})} zombieRoom={b.zombie_room_id} vip={!!p.vip_until && new Date(p.vip_until) > new Date()} levelUp={p.exp >= levelTotalExp(p.level) && p.exp - 16 < levelTotalExp(p.level) && p.level > 1 ? p.level : undefined} />}
      {msg && <p role="status" className="game-flash">{msg}</p>}
      {b.status === "active" && <div className="wap-divider" />}
      {b.status === "active" && <BattlePotions userId={user.id} hp={b.player_hp} max={b.player_max} onUsed={() => cache.invalidateQueries({ queryKey: ["battle", id] })} />}
      {b.status === "active" && <i className="game-battle-hint">Qalib geldiyiniz halda tecrübe,Qızıl ve eşya qazanmaq şansınız var.</i>}
    </div>
  </GameShell>;
}
