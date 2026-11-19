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
import { groupAction, type GroupRoom } from "@/lib/group-battles.functions";

const modeLabel = (r: GroupRoom) => r.mode === "mixed" ? "Qarışıq" : "Vampir VS İnsan";
const lvl = (n: number | null) => n === null ? "Limitsiz" : String(n);

export function GroupBattles({ userId, mode, roomId }: { userId: string; mode: "list" | "create" | "room"; roomId?: string }) {
  const { data } = useSuspenseQuery(groupsQuery(userId, mode === "room" ? roomId : undefined));
  const cache = useQueryClient(); const navigate = useNavigate(); const act = useServerFn(groupAction);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const [form, setForm] = useState({ name: "", capacity: 4, min: "", max: "", gold: 0, mode: "vs" as "vs" | "mixed" });
  const [inviting, setInviting] = useState(false);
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
    <h2 className="wap-title">Qrup Döyüşləri</h2>
    {data.rooms.length === 0 ? <p className="game-inset">Aktiv qrup yoxdur.</p> : data.rooms.map(r => <GameRow key={r.id}>
      <Link to="/groups/$id" params={{ id: r.id }}>{r.name}</Link> ({r.members.length}/{r.capacity}) {modeLabel(r)}{r.gold > 0 ? ` · ${r.gold} Qızıl` : ""} · {lvl(r.min_level)}-{lvl(r.max_level)}
    </GameRow>)}
    {data.mine ? <GameRow><Link to="/groups/$id" params={{ id: data.mine }}>Öz qrupuma qayıt</Link></GameRow> : <GameRow><Link to="/groups/create">[Yeni Qrup Yarad]</Link></GameRow>}
    {err}
  </GameShell>;

  if (mode === "create") return <GameShell userId={userId}>
    <form className="group-create" onSubmit={e => { e.preventDefault(); void run({ action: "create", name: form.name, capacity: form.capacity, min: form.min ? Number(form.min) : null, max: form.max ? Number(form.max) : null, gold: form.gold, mode: form.mode }, room => room && navigate({ to: "/groups/$id", params: { id: room } })); }}>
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
  const half = r.capacity / 2;
  const canJoin = (t: number) => !me && !data.mine && r.status === "waiting" && team(t).length < half;
  const Team = ({ t }: { t: number }) => <><h2 className="wap-title">{t === myTeam ? "Sizin Qrup" : "Rəqib qrup"}</h2>
    {team(t).length === 0 ? <p><i>Rəqib Döy yoxdur...</i></p> : team(t).map(m => <div key={m.user_id}><PlayerName id={m.user_id} player={{ login: m.login, side: m.side }}>{m.login} [{m.level}]</PlayerName></div>)}
    {r.mode === "mixed" && canJoin(t) && <Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run({ action: "join", room: r.id, team: t })}>[Qoşul]</Button>}</>;
  return <GameShell userId={userId}>
    {r.status === "waiting" ? <p className="game-inset">Döyüşün başlanmasına <b>{secs} san</b> qalıb</p> : <p className="game-inset">{r.status === "cancelled" ? "Otaq ləğv olundu. Qızıllar geri qaytarıldı." : "Döyüş başlayıb."}{r.battle_id && me ? <> <Link to="/pvp/$id" params={{ id: r.battle_id }}>Döyüş otağı</Link></> : null}</p>}
    <GameRow><Button variant="ghost" className="game-text-link" onClick={() => cache.invalidateQueries({ queryKey: ["groups"] })}>Səhifəni Yenilə</Button></GameRow>
    <h2 className="wap-title">Döyüş Məlumatları</h2>
    <div className="game-inset">
      <div><b>Qrupun adı:</b> {r.name}</div><div><b>Döyüşçü tutumu:</b> {r.capacity}</div><div><b>Döyüş növü:</b> {modeLabel(r)}</div>
      <div><b>Qoyulan qızıl:</b> {r.gold}</div><div><b>Qızıl fondu:</b> {r.fund}</div>
      <div><b>Minimum mərhələ:</b> {lvl(r.min_level)}</div><div><b>Maksimum mərhələ:</b> {lvl(r.max_level)}</div><div><b>Qrupu Yaradan:</b> {r.leader}</div>
    </div>
    <Team t={myTeam} /><Team t={myTeam === 0 ? 1 : 0} />
    {r.mode === "vs" && !me && !data.mine && r.status === "waiting" && <GameRow><Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run({ action: "join", room: r.id })}>[Qoşul]</Button></GameRow>}
    {me && r.status === "waiting" && <>
      <GameRow><Button variant="ghost" className="game-text-link group-invite-link" onClick={() => setInviting(v => !v)}>Döyüşçü çağır</Button></GameRow>
      {inviting && <div className="zombie-invite-list">{online.filter(p => p.profiles && !r.members.some(m => m.user_id === p.user_id)).map(p => <div className="game-online-player" key={p.user_id}><PlayerName player={p.profiles!} /><Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run({ action: "invite", room: r.id, login: p.profiles!.login }, () => setMsg("Çağırış göndərildi."))}> [Çağır]</Button></div>)}{online.length === 0 && <p>Onlayn oyunçu yoxdur.</p>}</div>}
      <GameRow><Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run({ action: "leave", room: r.id }, () => navigate({ to: "/groups" }))}>{me.user_id === r.leader_id ? "Otağı ləğv et" : "Qrupdan çıx"}</Button></GameRow>
    </>}
    {err}<GameRow><Link to="/groups">Geri</Link></GameRow>
  </GameShell>;
}
