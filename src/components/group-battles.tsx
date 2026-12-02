import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { onlineQuery } from "@/lib/game-data";
import { GameShell, GameRow } from "./game-shell";
import { PlayerName } from "./player-name";
import { Button } from "./ui/button";
import { groupsQuery } from "@/lib/group-battles-data";
import { pvpArenaQuery } from "@/lib/pvp-data";
import { pvpAttackBattles } from "@/lib/pvp-rules";
import { groupAction, type GroupRoom } from "@/lib/group-battles.functions";
import { gameAssets } from "@/lib/game-assets";
import { groupLeft } from "./group-access-guard";
import { GroupChat } from "./group-chat";

const modeLabel = (r: GroupRoom) => r.mode === "mixed" ? "Qarışıq" : "Vampir VS İnsan";
const lvl = (n: number | null) => n === null ? "Limitsiz" : String(n);

export function GroupBattles({ userId, mode, roomId }: { userId: string; mode: "list" | "create" | "room"; roomId?: string }) {
  const { data } = useSuspenseQuery(groupsQuery(userId, mode === "room" ? roomId : undefined));
  const cache = useQueryClient(); const navigate = useNavigate(); const act = useServerFn(groupAction);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const [form, setForm] = useState({ name: "", capacity: 4, min: "", max: "", gold: 0, mode: "vs" as "vs" | "mixed" });
  const [inviting, setInviting] = useState(false);
  const { data: arena = [] } = useQuery({ ...pvpArenaQuery, enabled: mode === "list" }); const attacks = pvpAttackBattles(arena);
  const { data: online = [] } = useQuery({ ...onlineQuery, enabled: inviting }); const [elapsed, setElapsed] = useState(0);
  useEffect(() => { setElapsed(0); const t = setInterval(() => setElapsed(v => v + 1000), 1000); return () => clearInterval(t); }, [data.server_now]);
  useEffect(() => { if (data.active_battle) void navigate({ to: "/pvp/$id", params: { id: data.active_battle }, replace: true }); }, [data.active_battle, navigate]);
  async function run(input: Parameters<typeof act>[0]["data"], after?: (room: string | null) => void) {
    setBusy(true); setMsg("");
    try { const r = await act({ data: input }); await cache.invalidateQueries({ queryKey: ["groups"] }); void cache.invalidateQueries({ queryKey: ["profile", userId] }); after?.(r.room); }
    catch (e) { setMsg(e instanceof Error ? e.message : "Əməliyyat alınmadı."); } finally { setBusy(false); }
  }
  const err = msg && <p role="status" className="wap-error">{msg}</p>;

  if (mode === "list") return <GameShell userId={userId}>
    <div className="group-reference group-list">
      <h2 className="group-list-title">Qrup Döyüşləri</h2>
      {data.rooms.map(r => <div className="group-list-room" key={r.id}>
        <img src={gameAssets.group} alt="" /><Link to="/groups/$id" params={{ id: r.id }}>{r.name} ({r.members.length}/{r.capacity})</Link>
      </div>)}
      {attacks.map(a => <div className="group-list-room group-list-attack" key={a.id}>
        <img src={gameAssets.arena} alt="" /><Link to="/pvp/$id/assist" params={{ id: a.id }}><PlayerName id={a.attacker.id} player={a.attacker}>{a.attacker.login}</PlayerName> vs <PlayerName id={a.defender.id} player={a.defender}>{a.defender.login}</PlayerName> ({a.size})</Link>
      </div>)}
      <div className="group-list-action">{data.mine ? <Link to="/groups/$id" params={{ id: data.mine }}>Öz qrupuma qayıt</Link> : <Link to="/groups/create">[Yeni Qrup Yarad]</Link>}</div>
      {err}
    </div>
  </GameShell>;

  if (mode === "create") return <GameShell userId={userId}>
    <form className="group-create group-reference" onSubmit={e => { e.preventDefault(); void run({ action: "create", name: form.name, capacity: form.capacity, min: form.min ? Number(form.min) : null, max: form.max ? Number(form.max) : null, gold: form.gold, mode: form.mode }, room => room && navigate({ to: "/groups/$id", params: { id: room } })); }}>
      <label>Otağın Adı<input required maxLength={30} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
      <label>Oyunçu Tutumu<select className="game-battle-select" value={form.capacity} onChange={e => setForm({ ...form, capacity: Number(e.target.value) })}>{[4, 6, 8, 10, 12].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
      <label>Minimum Mərhələ:<select className="game-battle-select" value={form.min} onChange={e => setForm({ ...form, min: e.target.value })}><option value="">Limitsiz</option>{Array.from({ length: 13 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></label>
      <label>Maksimum Mərhələ:<select className="game-battle-select" value={form.max} onChange={e => setForm({ ...form, max: e.target.value })}><option value="">Limitsiz</option>{Array.from({ length: 14 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></label>
      <label>Qızıl:<select className="game-battle-select" value={form.gold} onChange={e => setForm({ ...form, gold: Number(e.target.value) })}><option value={0}>Qızılsız</option>{[50, 500, 1000].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
      <label>Döyüş növü:<select className="game-battle-select" value={form.mode} onChange={e => setForm({ ...form, mode: e.target.value as "vs" | "mixed" })}><option value="vs">Vampir VS İnsan</option><option value="mixed">Qarışıq</option></select></label>
      <Button variant="wap" className="group-create-btn" disabled={busy}>Ok</Button>
    </form>
    {err}<div className="group-create-back"><Button variant="wap" className="group-create-btn" onClick={() => navigate({ to: "/groups" })}>Geri</Button></div>
  </GameShell>;

  const r = data.rooms[0];
  if (!r) return <GameShell userId={userId}><p className="game-inset">Otaq tapılmadı.</p><GameRow><Link to="/groups">Geri</Link></GameRow></GameShell>;
  const me = r.members.find(m => m.user_id === userId);
  const secs = Math.max(0, Math.ceil((Date.parse(r.start_at) - Date.parse(data.server_now) - elapsed) / 1000));
  const myTeam = me?.team ?? 0;
  const team = (t: number) => r.members.filter(m => m.team === t);
  const pending = new Set(r.pending_invites ?? []);
  const leave = () => { groupLeft.current = true; void run({ action: "leave", room: r.id }, () => { void navigate({ to: "/groups" }); setTimeout(() => { groupLeft.current = false; }, 3000); }); };
  const Team = ({ t }: { t: number }) => <><h2 className="wap-title">{t === myTeam ? "Sizin Qrup" : "Rəqib qrup"}</h2>
    <div className="group-waiting-members">{team(t).length === 0 ? <p><i>Rəqib yoxdur...</i></p> : team(t).map(m => <div key={m.user_id}><Link to="/warrior" search={{ id: m.user_id }}><PlayerName id={m.user_id} player={{ login: m.login, side: m.side }}>{m.login} [{m.level}]</PlayerName></Link></div>)}</div></>;
  if (!me) return <GameShell userId={userId}><div className="group-reference group-details">
    <b>Oyun Növü: Qrup</b>
    <div><b>Döyüşçü tutumu:</b> {r.capacity}</div><div><b>Döyüş növü:</b> {modeLabel(r)}</div>
    <div><b>Qoyulan Qızıl:</b> {r.gold}</div><div><b>Qızıl Fondu:</b> {r.fund}</div>
    <div><b>Minimum Mərhələ:</b> {lvl(r.min_level)}</div><div><b>Maksimum Mərhələ:</b> {lvl(r.max_level)}</div>
    <b>Döyüşdə Olanlar</b>{r.members.map(m => <div key={m.user_id}><Link to="/warrior" search={{ id: m.user_id }}><PlayerName id={m.user_id} player={{ login: m.login, side: m.side }}>{m.login} [{m.level}]</PlayerName></Link></div>)}
    {!data.mine && r.status === "waiting" && <div className="group-details-join"><Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run({ action: "join", room: r.id })}>[Qrupa Daxil ol]</Button></div>}
    {err}<div className="group-details-back"><Button variant="wap" onClick={() => navigate({ to: "/groups" })}>Geri</Button></div>
  </div></GameShell>;
  return <GameShell userId={userId}><div className="group-reference group-waiting">
    {r.status === "waiting" ? <div className="group-waiting-countdown"><span>Döyüşün başlanmasına <b>{secs} san</b> qalıb</span></div> : <p className="game-inset">{r.status === "cancelled" ? "Otaq ləğv olundu. Qızıllar geri qaytarıldı." : "Döyüş başlayıb."}{r.battle_id && me ? <> <Link to="/pvp/$id" params={{ id: r.battle_id }}>Döyüş otağı</Link></> : null}</p>}
    <GameRow><Button variant="ghost" className="game-text-link" onClick={() => cache.invalidateQueries({ queryKey: ["groups"] })}>Səhifəni Yenilə</Button></GameRow>
    <h2 className="wap-title">Döyüş Məlumatları</h2>
    <div className="group-waiting-info">
      <div><b>Qrupun adı:</b> {r.name}</div><div><b>Döyüşçü tutumu:</b> {r.capacity}</div><div><b>Döyüş növü:</b> {modeLabel(r)}</div>
      <div><b>Qoyulan qızıl:</b> {r.gold}</div><div><b>Qızıl fondu:</b> {r.fund}</div>
      <div><b>Minimum mərhələ:</b> {lvl(r.min_level)}</div><div><b>Maksimum mərhələ:</b> {lvl(r.max_level)}</div><div><b>Qrupu Yaradan:</b> {r.leader}</div>
    </div>
    <Team t={myTeam} /><Team t={myTeam === 0 ? 1 : 0} />
    {!me && !data.mine && r.status === "waiting" && <GameRow><Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run({ action: "join", room: r.id })}>[Qoşul]</Button></GameRow>}
    {me && r.status === "waiting" && <>
      <GameRow><Button variant="ghost" className="game-text-link group-invite-link" onClick={() => setInviting(v => !v)}>Döyüşçü çağır</Button></GameRow>
      {inviting && <div className="zombie-invite-list">{online.filter(p => p.profiles && !r.members.some(m => m.user_id === p.user_id)).map(p => { const profile = p.profiles; if (!profile) return null; return <div className="game-online-player" key={p.user_id}><PlayerName player={profile} />{pending.has(p.user_id) ? <span className="game-text-link" aria-disabled="true"> [Çağırılıb]</span> : <Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run({ action: "invite", room: r.id, login: profile.login }, () => setMsg("Çağırış göndərildi."))}> [Çağır]</Button>}</div>; })}{online.length === 0 && <p>Onlayn oyunçu yoxdur.</p>}</div>}
      <GroupChat room={r.id} />
      <GameRow><Button variant="ghost" className="game-text-link" disabled={busy} onClick={leave}>{me.user_id === r.leader_id ? "Otağı ləğv et" : "Qrupdan çıx"}</Button></GameRow>
    </>}
    {err}</div>
  </GameShell>;
}
