import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { GameShell } from "./game-shell";
import { PlayerName } from "./player-name";
import { Button } from "./ui/button";
import { pvpWatchQuery } from "@/lib/pvp-data";
import { joinPvpAssist } from "@/lib/pvp.functions";
import { pvpRoomOrder } from "@/lib/pvp-rules";

export function PvpAssist({ id, userId }: { id: string; userId: string }) {
  const { data } = useSuspenseQuery(pvpWatchQuery(id));
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const join = useServerFn(joinPvpAssist);
  const navigate = useNavigate();
  const cache = useQueryClient();
  const battle = data.battle;
  const choices = [battle.attacker_id, battle.defender_id].flatMap(playerId => {
    const member = data.members.find(item => item.user_id === playerId);
    return member ? [member] : [];
  });
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || busy) { if (!selected) setError("Kömək ediləcək oyunçunu seçin"); return; }
    setBusy(true); setError("");
    try {
      await join({ data: { battle: id, target: selected } });
      await Promise.all([cache.invalidateQueries({ queryKey: ["pvp"] }), cache.invalidateQueries({ queryKey: ["pvp-arena"] }), cache.invalidateQueries({ queryKey: ["pvp-watch", id] })]);
      await navigate({ to: "/pvp/$id", params: { id }, ignoreBlocker: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Köməyə qoşulmaq alınmadı.");
    } finally { setBusy(false); }
  }
  return <GameShell userId={userId}>
    <div className="wap-title">Köməyə get</div>
    {[0, 1].map(team => <div className="game-inset" key={team}><b>{team === 0 ? "Hücum edənin tərəfi" : "Hücuma məruz qalanın tərəfi"}</b>
      {pvpRoomOrder(data.members.filter(m => m.team === team), team === 0 ? battle.attacker_id : battle.defender_id).map(m => <div key={m.user_id}><Link to="/warrior" search={{ id: m.user_id }}><PlayerName id={m.user_id} player={m}>{m.login}</PlayerName></Link> [{m.level}] ({m.hp}/{m.max_hp})</div>)}
    </div>)}
    <p className="game-inset">Köməyə getmək istədiyiniz oyunçunu seçin.</p>
    {battle.status !== "active" ? <p className="game-inset">Döyüş artıq bitib.</p> : <form className="game-inset" onSubmit={submit}>
      {choices.map(member => <label className="game-row" key={member.user_id}><input type="radio" name="assist-target" value={member.user_id} checked={selected === member.user_id} onChange={() => setSelected(member.user_id)} /> <PlayerName id={member.user_id} player={member}>{member.login}</PlayerName> [{member.level}] {member.user_id === battle.attacker_id ? "(Hücum edən)" : "(Hücuma məruz qalan)"}</label>)}
      <Button variant="wap" type="submit" disabled={busy || choices.length === 0}>{busy ? "Qoşulur..." : "Ok"}</Button>
    </form>}
    {error && <p className="wap-error" role="alert">{error}</p>}
    <div className="game-row"><Link to="/groups">Qrup döyüşlərinə qayıt</Link></div>
    <div className="game-row"><Link to="/arena">Arenaya qayıt</Link></div>
  </GameShell>;
}
