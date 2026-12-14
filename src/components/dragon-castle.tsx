import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { GameShell, GameRow } from "./game-shell";
import { Button } from "./ui/button";
import { PlayerName } from "./player-name";
import { CombatInviteButton } from "./combat-invite-button";
import { combatInvitesQuery } from "@/lib/combat-invites";
import { dragonQuery } from "@/lib/dragon-data";
import { dragonAction } from "@/lib/dragon.functions";
import { applyDragonShot, applyDragonSnapshot, createDragonInteractionGate, dragonSelectionAfter } from "@/lib/dragon-refresh";
import { dragonBoxes, dragonPositions, dragonCanOpenBox, dragonBoxContents, dragonHealthPercent, DRAGON_HP } from "@/lib/dragon-rules";
import { onlineQuery } from "@/lib/game-data";
import dragon from "@/assets/dragon-reference.png.asset.json";
import box1 from "@/assets/zombie/box-1.png.asset.json";
import box2 from "@/assets/zombie/box-2.png.asset.json";
import box3 from "@/assets/zombie/box-3.png.asset.json";
import box4 from "@/assets/zombie/box-4.png.asset.json";
import box5 from "@/assets/zombie/box-5.png.asset.json";
const boxImages = [box1,box2,box3,box4,box5];
type Mode = "entry" | "create" | "room" | "rewards" | "invite";

export function DragonCastle({ userId, mode, groupId }: { userId: string; mode: Mode; groupId?: string }) {
  const { data } = useSuspenseQuery(dragonQuery(userId, groupId));
  const { group, own, members } = data;
  const action = useServerFn(dragonAction); const cache = useQueryClient(); const navigate = useNavigate();
  const [busy,setBusy] = useState(false); const [message,setMessage] = useState("");
  const inFlight = useRef(createDragonInteractionGate());
  const [shooting, setShooting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [name,setName] = useState(""); const [body,setBody] = useState(""); const [direction,setDirection] = useState(0);
  const [leaving,setLeaving] = useState(false); const [shown,setShown] = useState<number|null>(null);
  const { data: online = [] } = useQuery({ ...onlineQuery, enabled: mode === "invite" });
  const { data: sentInvites = [] } = useQuery({ ...combatInvitesQuery(userId, "dragon", groupId), enabled: mode === "invite" && !!groupId });
  const dragonDead = !!own && group?.hp === 0;
  // The chest gate re-reads only when this dragon is dead, so live shots carry no extra traffic.
  useEffect(() => { if (dragonDead) void cache.invalidateQueries({ queryKey: ["dragon-pending", userId] }); }, [dragonDead, group?.id, cache, userId]);
  async function run(input: Parameters<typeof action>[0]["data"]) {
    if (!inFlight.current.begin()) return false;
    setBusy(true); setShooting(input.action === "shoot"); setMessage("");
    try {
      if (input.action === "shoot") await cache.cancelQueries({ queryKey: ["dragon", userId] });
      const result = await action({ data: input });
      if (result.message) setMessage(result.message);
      if (input.action === "chat") setBody("");
      if (result.shot && input.group) applyDragonShot(cache, userId, input.group, result.shot);
      else if (result.snapshot && input.group) await applyDragonSnapshot(cache, userId, input.group, result.snapshot);
      else if (input.action === "shoot" && input.group) void cache.invalidateQueries({ queryKey: ["dragon", userId, input.group], exact: true }).catch(() => {});
      else await cache.invalidateQueries({ queryKey: ["dragon", userId] });
      setDirection(selected => dragonSelectionAfter(input.action, selected));
      if (input.action === "box") void Promise.all([cache.invalidateQueries({ queryKey: ["profile", userId] }), cache.invalidateQueries({ queryKey: ["owned", userId] }), cache.invalidateQueries({ queryKey: ["consumables-owned", userId] })]);
      if (input.action === "create" || input.action === "join" || input.action === "leave") void cache.invalidateQueries({ queryKey: ["dragon-access"] });
      if (result.group) await navigate({ to: "/castles/dragon/room/$id", params: { id: result.group } });
      if (input.action === "leave") { setLeaving(false); await navigate({ to: "/castles/dragon" }); }
      if (input.action === "invite") void cache.invalidateQueries({ queryKey: ["combat-invites", userId] });
      return !result.message?.includes("vaxtı bitib");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Yenidən cəhd edin.");
      if (input.action === "shoot" && input.group) void cache.invalidateQueries({ queryKey: ["dragon", userId, input.group], exact: true }).catch(() => {});
      return false;
    }
    finally { inFlight.current.end(); setBusy(false); setShooting(false); }
  }
  async function refreshRoom() {
    if (!inFlight.current.begin()) return;
    setRefreshing(true);
    try {
      await cache.refetchQueries({ queryKey: ["dragon", userId], type: "active" }, { throwOnError: true });
      setDirection(selected => dragonSelectionAfter("refresh", selected));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Yenidən cəhd edin.");
    } finally {
      inFlight.current.end(); setRefreshing(false);
    }
  }
  return <GameShell userId={userId}><section className="dragon-castle">
    <h1 className="wap-title">Dragon Castle</h1>
    {(mode === "entry" || mode === "rewards") && <p className="dragon-about">Qalaya giriş Bakı vaxtı ilə 21:00–22:00 arasındadır. Saat 22:00-da əjdahanın canı 30%-dən aşağıdırsa, döyüş 23:00-dək uzanır.</p>}
    {message && <p className="game-flash" role="status">{message}</p>}
    {mode === "entry" && <>
      <div className="dragon-about"><b>Haqqında:</b> Əjdahaya qarşı maksimum 10 nəfərlik qrupla döyüşün. Hər oyunçu 2000 canla başlayır. Əşyalar və şəxsi parametrlər bu döyüşə təsir etmir. Düzgün mövqedən ox atın; səhv seçim 200 can aparır.</div>
      {own?.active && group && <GameRow><Link to="/castles/dragon/room/$id" params={{ id: group.id }}>Döyüşə davam et — {group.name}</Link></GameRow>}
      {own && !own.active && group && <GameRow><Link to="/castles/dragon/room/$id/rewards" params={{ id: group.id }}>Son döyüşün hədiyyələri — {group.name}</Link></GameRow>}
      <h2 className="wap-title">Aktiv qrupların siyahısı</h2>
      {data.groups.filter(g => g.status === "active").map(g => <div key={g.id} className="zombie-group-row"><Button variant="ghost" className="game-text-link" disabled={busy || !data.is_open && own?.group_id !== g.id || (g.count ?? 0) >= 10 && own?.group_id !== g.id || !!own?.active && own.group_id !== g.id} onClick={() => own?.group_id === g.id ? void navigate({ to: "/castles/dragon/room/$id", params: { id: g.id } }) : void run({ action: "join", group: g.id })}>{g.name} ({g.count ?? 0}/10)</Button></div>)}
      {!data.groups.some(g => g.status === "active") && <p className="dragon-about">Aktiv qrup yoxdur.</p>}
      {data.is_open ? <GameRow><Link to="/castles/dragon/create">[Yeni qrup yarat]</Link></GameRow> : <p className="dragon-about">Yeni qrup yaratmaq və qoşulmaq üçün saat 21:00-ı gözləyin.</p>}
    </>}
    {mode === "create" && <form className="zombie-create" onSubmit={e => { e.preventDefault(); void run({ action: "create", name }); }}><label>Qrupun adı<input required maxLength={40} value={name} onChange={e => setName(e.target.value)} /></label><p>Oyunçu tutumu: 10 nəfər</p><Button variant="wap" disabled={busy || !data.is_open || !!own?.active}>Yarat</Button></form>}
    {["room","rewards","invite"].includes(mode) && (!group || !own ? <p className="dragon-about">Bu qrupda deyilsiniz.</p> : <>
      {mode === "room" && <>
        <div className="dragon-stats"><div className="dragon-damage">✊ Cəmi vurduğum Zərbə: {own.damage}</div><div>♥ Mənim canım: {own.hp}</div><div>♥ Əjdahanın Canı: {group.hp}</div></div>
        {group.status === "active" && own.active ? <>
          <p className="dragon-instruction">{own.hint && <img className="dragon-hint" alt="Mövqe göstərişi" width={160} height={38} draggable={false} src={`data:image/svg+xml;utf8,${encodeURIComponent(own.hint)}`} />}Şəkildəki mövqedən ox-u atın</p>
          <form className="dragon-shot" aria-busy={shooting} onSubmit={e => { e.preventDefault(); void run({ action: "shoot", group: group.id, direction, version: own.version }); }}><label>Mövqe:<select className="wap-select" value={direction} onChange={e => setDirection(Number(e.target.value))}>{dragonPositions.map((p,i) => <option key={p} value={i}>{p}</option>)}</select></label><Button variant="wap" disabled={busy}>{shooting ? "Ox atılır..." : "Ox At"}</Button></form>
        </> : <p className="dragon-instruction">{group.status === "won" ? "Qələbə! Əjdaha məğlub edildi." : own.hp === 0 ? "Canınız bitdi. Döyüşünüz sona çatdı." : "Qrupda döyüşünüz bitib."}</p>}
        <div className="dragon-health"><span>{dragonHealthPercent(group.hp,DRAGON_HP)}%</span><progress aria-label="Əjdahanın canı" max={DRAGON_HP} value={group.hp} /></div>
        <img className="dragon-figure" src={dragon.url} width={291} height={164} alt="Əjdaha" />
        <GameRow><Button variant="ghost" className="game-text-link" aria-disabled={busy || refreshing} onClick={() => void refreshRoom()}>{refreshing ? "Yenilənir..." : "Səhifəni Yenilə"}</Button></GameRow>
        <GameRow><Link to="/castles/dragon/room/$id/rewards" params={{ id: group.id }}>Hədiyyələr</Link></GameRow>
        {own.active && <GameRow><Link to="/castles/dragon/room/$id/invite" params={{ id: group.id }}>Döyüşçü çağır</Link></GameRow>}
        <h2 className="wap-title">Qrupda Olanlar</h2><div className="zombie-members">{members.map(m => <div key={m.id}><Link to="/warrior" search={{ id: m.id }}><PlayerName player={m} /></Link> ({m.damage}){!m.active && " — Döyüşü bitib"}</div>)}</div>
        {own.active && <form className="game-chat-form zombie-chat-form" onSubmit={e => { e.preventDefault(); void run({ action: "chat",group:group.id,body }); }}><input aria-label="Qrup söhbəti" maxLength={500} value={body} onChange={e => setBody(e.target.value)} /><Button variant="wap" disabled={busy || !body.trim()}>Göndər</Button></form>}
        <div className="game-chat-messages">{data.chat.map(c => <div key={c.id}><PlayerName player={{ id:c.user_id,login:c.login,level:c.level,side:c.side }} /> » <span className="zombie-chat-body">{c.body}</span></div>)}</div>
        {own.active && (leaving ? <div className="dragon-leave" role="alert"><p>Qrupu tərk etmək istəyirsiniz?</p><Button variant="wap" disabled={busy} onClick={() => run({ action:"leave",group:group.id })}>Hə</Button><Button variant="wap" disabled={busy} onClick={() => setLeaving(false)}>Yox</Button></div> : <GameRow><Button variant="ghost" className="game-text-link" onClick={() => setLeaving(true)}>Qrupu tərk et</Button></GameRow>)}
      </>}
      {mode === "rewards" && <>
        <div className="dragon-about">Cəmi vurduğum Zərbə: <b>{own.damage}</b></div>
        {group.hp > 0 && <p className="dragon-about">Qutular yalnız Əjdahanın canı 0 olduqda açılır.</p>}
        {dragonBoxes.map((cost,i) => { const opened = data.rewards.some(r => r.box === i+1); const can = dragonCanOpenBox(own.damage,i+1,group.hp,data.rewards.map(r => r.box)); return <div key={cost} className="dragon-box">
          <Button variant="ghost" className="zombie-gift" onClick={() => setShown(shown === i ? null : i)}><img src={boxImages[i]?.url} alt={`${i+1}-ci qutu`} width={50} height={50} /><span className="zombie-gift-description"><span>= ({cost} Zərbə)</span><span>{opened ? "Açılıb" : can ? "Açmaq olar" : "Bağlıdır"}</span></span></Button>
          {shown === i && <div className="dragon-about"><b>Çıxa bilər:</b> {dragonBoxContents[i]}{can && <div><Button variant="wap" disabled={busy} onClick={() => run({ action:"box",group:group.id,box:i+1 })}>Qutunu aç</Button></div>}</div>}
        </div>; })}
        <p className="dragon-about">Zərbə xalı silinmir: hər qutu bir dəfə açılır.</p>
        {data.rewards.length > 0 && <><h2 className="wap-title">Aldığım hədiyyələr</h2>{data.rewards.map((r,i) => <GameRow key={`${r.created_at}-${i}`}>{r.box}-ci qutu: {r.reward_name}</GameRow>)}</>}
      </>}
      {mode === "invite" && <div className="zombie-invite-list">{online.filter(p => !members.some(m => m.id === p.user_id && m.active)).map(p => <div className="game-online-player" key={p.user_id}><PlayerName player={p.profiles} /><CombatInviteButton status={sentInvites.find(i => i.recipient_id === p.user_id)?.status} disabled={!own.active} onInvite={() => run({ action:"invite",group:group.id,target:p.user_id })} /></div>)}{online.length === 0 && <p>Onlayn oyunçu yoxdur.</p>}</div>}
      {mode !== "room" && <GameRow><Link to="/castles/dragon/room/$id" params={{ id:group.id }}>Dragon Castle — Qrupa qayıt</Link></GameRow>}
    </>)}
    {mode !== "entry" && <GameRow><Link to="/castles/dragon">Dragon Castle</Link></GameRow>}
    <div className="wap-divider" /><GameRow><Link to="/castles">Qorxulu Qalalar</Link></GameRow><GameRow><Link to="/game">Ana səhifə</Link></GameRow>
  </section></GameShell>;
}