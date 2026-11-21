import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { GameShell, GameRow } from "./game-shell";
import { Button } from "./ui/button";
import { PlayerName } from "./player-name";
import { zombieQuery, zombieChatQuery } from "@/lib/zombie-data";
import { zombieAction } from "@/lib/zombie.functions";
import { zombieBoxes, zombieDifficulties, zombieSeconds } from "@/lib/zombie-rules";
import { rememberZombieBattle, type ZombieAccess } from "@/lib/zombie-access";
import { CombatInviteButton } from "./combat-invite-button";
import { combatInvitesQuery } from "@/lib/combat-invites";
import { onlineQuery } from "@/lib/game-data";
import fence from "@/assets/zombie/fence.png.asset.json";
import warrior from "@/assets/zombie/warrior.png.asset.json";
import first from "@/assets/zombie/first.png.asset.json";
import second from "@/assets/zombie/second.png.asset.json";
import arrow from "@/assets/big/ui-right.png.asset.json";
import box1 from "@/assets/zombie/box-1.png.asset.json";
import box2 from "@/assets/zombie/box-2.png.asset.json";
import box3 from "@/assets/zombie/box-3.png.asset.json";
import box4 from "@/assets/zombie/box-4.png.asset.json";
import box5 from "@/assets/zombie/box-5.png.asset.json";
const boxImages = [box1, box2, box3, box4, box5];
type Mode = "entry" | "create" | "room" | "info" | "invite" | "history";

export function ZombieArena({ allies = 0, busy, onAttack }: { allies?: number; busy: boolean; onAttack: () => void }) {
  return <div className="zombie-arena" aria-label="Zombi döyüş meydanı">
    <img className="zombie-fence zombie-fence-top" src={fence.url} alt="" />
    <img className="zombie-warrior" src={warrior.url} alt="Döyüşçünüz" />
    <Button variant="ghost" className="zombie-forward" aria-label="Zombiyə hücum et" disabled={busy} onClick={onAttack}><img src={arrow.url} alt="" /></Button>
    <img className="zombie-enemy zombie-enemy-first" src={first.url} alt="Zombi" />
    <img className="zombie-enemy zombie-enemy-second" src={second.url} alt="Zombi" />
    <img className="zombie-fence zombie-fence-bottom" src={fence.url} alt="" />
  </div>;
}

export function ZombieCastle({ userId, mode, roomId }: { userId: string; mode: Mode; roomId?: string }) {
  const { data } = useSuspenseQuery(zombieQuery(userId));
  const action = useServerFn(zombieAction); const cache = useQueryClient(); const navigate = useNavigate();
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  const [name, setName] = useState(""); const [capacity, setCapacity] = useState<2 | 3 | 4>(2); const [difficulty, setDifficulty] = useState<"weak" | "simple" | "strong">("weak");
  const [body, setBody] = useState(""); const [now, setNow] = useState(Date.now());
  const ownActive = data.members.find(m => m.user_id === userId && m.active);
  const room = data.rooms.find(r => r.id === (roomId ?? ownActive?.room_id));
  const members = data.members.filter(m => m.room_id === room?.id);
  const own = members.find(m => m.user_id === userId);
  const activeMembers = members.filter(m => m.active);
  const arena = mode === "room" && room?.status === "active" && own?.active;
  const { data: chat = [] } = useQuery({ ...zombieChatQuery(room?.id ?? ""), enabled: !!room && !!own && (mode === "room") });
  const { data: online = [] } = useQuery({ ...onlineQuery, enabled: mode === "invite" });
  const { data: sentInvites = [] } = useQuery({ ...combatInvitesQuery(userId, "zombie", roomId), enabled: mode === "invite" && !!roomId });
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  async function run(input: Parameters<typeof action>[0]["data"]) {
    if (busy) return false;
    setBusy(true); setMessage("");
    try {
      const result = await action({ data: input });
      if (result.message) setMessage(result.message);
      if (input.action === "chat") setBody("");
      if (result.battle) {
        if (!input.room) throw new Error("Döyüşün otağı tapılmadı.");
        const battle = result.battle;
        const battleRoom = input.room;
        cache.setQueryData<ZombieAccess>(["zombie-access", userId], current => rememberZombieBattle(current, battleRoom, battle));
        void cache.invalidateQueries({ queryKey: ["zombie", userId] });
        await navigate({ to: "/battle/$id", params: { id: battle }, ignoreBlocker: true });
        return true;
      }
      await Promise.all([cache.invalidateQueries({ queryKey: ["zombie", userId] }), cache.invalidateQueries({ queryKey: ["zombie-chat"] })]);
      if (result.room && ["create", "join", "accept"].includes(input.action)) await navigate({ to: "/castles/zombie/room/$id", params: { id: result.room } });
      if (input.action === "invite") void cache.invalidateQueries({ queryKey: ["combat-invites", userId] });
      return true;
    } catch (e) { setMessage(e instanceof Error ? e.message : "Yenidən cəhd edin."); return false; }
    finally { setBusy(false); }
  }
  const chatForm = <><form className={`game-chat-form zombie-chat-form${arena ? " zombie-chat-centered" : ""}`} onSubmit={e => { e.preventDefault(); if (room) void run({ action: "chat", room: room.id, body }); }}><input aria-label="Qrup söhbəti" value={body} maxLength={500} onChange={e => setBody(e.target.value)} /><Button variant="wap" disabled={busy || !body.trim()}>Gönder</Button></form><div className="game-chat-messages zombie-chat-messages">{chat.map(c => <div key={c.id}><PlayerName player={c.profiles} /> <span className="zombie-chat-body">» {c.body}</span><Button variant="ghost" className="game-text-link" aria-label={`${c.profiles?.login} oyunçusuna yaz`} onClick={() => setBody(`${c.profiles?.login ?? ""}, `)}> [x]</Button></div>)}</div></>;
  return <GameShell userId={userId}><section className="zombie-castle">
    {!arena && mode !== "info" && <h1 className="wap-title">Zombie Castle</h1>}
    {message && <p role="status" className="game-flash">{message}</p>}
    {mode === "entry" && <>
      <div className="zombie-about"><b>Haqqında:</b><div>Siz bu qalada zombilere qarşı döyüşeceksiz.Qalada ki zombiler xautik olduğuna göre ,qalaya girmek üçün mütlek qrup yaradıb ve ya hansısa qrupa daxil olmalısız. <Link to="/castles/zombie/history">Etraflı</Link></div></div>
      <div className="zombie-list-title">Aktiv qrupların siyahısı</div>
      {data.rooms.filter(r => r.status !== "closed").map(r => <div className="zombie-group-row" key={r.id}><Button variant="ghost" className="game-text-link" disabled={busy || r.status !== "waiting" && ownActive?.room_id !== r.id} onClick={() => ownActive?.room_id === r.id ? void navigate({ to: "/castles/zombie/room/$id", params: { id: r.id } }) : void run({ action: "join", room: r.id })}>{r.name} ({data.members.filter(m => m.room_id === r.id && m.active).length}/{r.capacity})</Button></div>)}
      <div className="zombie-entry-links"><Link to="/castles/zombie/create">[Qrup Yarad]</Link><br /><Link to="/castles/zombie/history">Gün erzinde yaradılan qruplar</Link></div>
    </>}
    {mode === "create" && <form className="zombie-create" onSubmit={e => { e.preventDefault(); void run({ action: "create", name, capacity, difficulty }); }}>
      <label>Otaqin Adı<input value={name} maxLength={40} required onChange={e => setName(e.target.value)} /></label>
      <label>Oyunçu Tutumu<select className="wap-select" value={capacity} onChange={e => { const v = Number(e.target.value); if (v === 2 || v === 3 || v === 4) setCapacity(v); }}>{[2,3,4].map(n => <option key={n}>{n}</option>)}</select></label>
      <label className="zombie-difficulty">Oyunun Gerginliyi:<select className="wap-select" value={difficulty} onChange={e => { const v = e.target.value; if (v === "weak" || v === "simple" || v === "strong") setDifficulty(v); }}>{zombieDifficulties.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}</select></label>
      <Button variant="wap" disabled={busy}>Ok</Button>
    </form>}
    {mode === "history" && <><div className="zombie-history-copy">Qrup yaradıldıqdan sonra 180 saniyə ərzində ikinci döyüşçü qoşulmasa otaq ləğv olunur. Hər qələbə 130 xal verir. Enerji olmadıqda döyüşmək mümkün deyil.</div>{data.rooms.filter(r => new Date(r.created_at).toLocaleDateString("en-CA", { timeZone: "Asia/Baku" }) === new Date(now).toLocaleDateString("en-CA", { timeZone: "Asia/Baku" })).map(r => <div className="zombie-group-row" key={r.id}>{r.name} ({r.status === "closed" ? "Bitib" : r.status === "active" ? "Döyüşdə" : "Gözləmə"})</div>)}</>}
    {(mode === "room" || mode === "info" || mode === "invite") && (!room ? <p className="game-flash">Otaq tapılmadı.</p> : <>
      {mode === "invite" ? <div className="zombie-invite-list">{online.filter(p => p.user_id !== userId && !activeMembers.some(m => m.user_id === p.user_id)).map(p => <div className="game-online-player" key={p.user_id}><PlayerName player={p.profiles} /><CombatInviteButton status={sentInvites.find(i => i.recipient_id === p.user_id)?.status} onInvite={() => run({ action: "invite", room: room.id, target: p.user_id })} /></div>)}<Link to="/castles/zombie/room/$id" params={{ id: room.id }}>Geri</Link></div> : <>
        {arena ? <>
          <div className="zombie-arena-heading"><div><b>Qalanın adı-</b>Zombie Castle</div><div>Zerbe atmaq üçün {zombieSeconds(own?.deadline ?? null, now)} san. vaxtınız var!</div><div>Etab:{room.stage} | Zombi:{room.remaining} | Xal:{own?.points ?? 0}</div><Link to="/castles/zombie/room/$id/info" params={{ id: room.id }}>Qrup melumatları</Link></div>
          <ZombieArena allies={activeMembers.length - 1} busy={busy} onAttack={() => run({ action: "attack", room: room.id })} />{chatForm}
        </> : <>
          {mode === "room" && room.status === "waiting" && own?.active && <><div className="zombie-waiting-actions"><GameRow><Button variant="ghost" className="game-text-link" onClick={() => cache.refetchQueries({ queryKey: ["zombie", userId] })}>Sehifeni Yenile</Button></GameRow><GameRow><Link to="/castles/zombie/room/$id/invite" params={{ id: room.id }}>Döyüşçü çağır</Link></GameRow><GameRow><Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run({ action: "start", room: room.id })}>Oyuna Başla</Button></GameRow></div>{activeMembers.length < 2 && <div className="zombie-countdown">{zombieSeconds(room.join_deadline, now)} san.</div>}</>}
          {mode === "room" && (room.status === "closed" || !own?.active) && <p className="game-flash">Qrupda döyüşünüz bitib.</p>}
          {mode === "room" && <h2 className="wap-title">Qrup Melumatları</h2>}
          <div className={`zombie-room-details${mode === "info" ? " zombie-info-details" : ""}`}>{mode === "info" && <div><b>Qalanın adı-</b>Zombie Castle</div>}<div><b>Qrupun adı:</b>{room.name}</div><div><b>Döyüşçü tutumu:</b> {room.capacity}</div><div><b>Oyunun Gerginliyi:</b>{room.difficulty === "weak" ? "Sade" : room.difficulty === "simple" ? "Normal" : "Çetin"}</div>{mode === "info" && <><div><b>Etab:</b> {room.stage}/10</div><div><b>Zombi:</b>{room.remaining}</div></>}</div>
          {mode === "room" ? <h2 className="wap-title">Qrupda Olanlar</h2> : <b>Qrupda olanlar:</b>}
          <div className="zombie-members">{members.map(m => <div key={m.user_id}><PlayerName player={m.profiles} />{mode === "info" && <> (Xal:{m.points})</>}</div>)}</div>
          {mode === "room" && room.status === "waiting" && own?.active ? chatForm : null}
          {(mode === "info" || room.status === "closed" || !own?.active) && <><b className="zombie-gifts-title">Hediyyeler:</b>{zombieBoxes.map((b, i) => <Button key={b.number} variant="ghost" className="zombie-gift" disabled={busy || !own || own.points < b.cost} onClick={() => run({ action: "box", room: room.id, box: b.number })}><img src={boxImages[i]?.url} alt={`${b.number} nömrəli qutu`} /><span className="zombie-gift-description"><span>= ({b.cost} Xal)</span><span>{b.reward}</span></span></Button>)}</>}
        </>}
      </>}
      {mode !== "room" && <GameRow><Link to="/castles/zombie/room/$id" params={{ id: room.id }}>➜ Zombie Castle</Link></GameRow>}
    </>)}
    {mode === "create" || mode === "history" ? <GameRow><Link to="/castles/zombie">● Zombie Castle</Link></GameRow> : null}
    {(mode === "entry" || mode === "room") && <><div className="wap-divider" /><GameRow><Link to="/game">Ana sehife</Link></GameRow></>}
  </section></GameShell>;
}