import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Suspense, useState } from "react";
import { GameShell, GameRow } from "@/components/game-shell";
import { Button } from "@/components/ui/button";
import { PlayerName } from "@/components/player-name";
import { gameHead, profileQuery } from "@/lib/game-data";
import { moderationQuery } from "@/lib/moderation-data";
import { moderationAction, reviewMail, giveCommunicationBan, revokeCommunicationBan, unblockFlood, clearGeneralChat, readBattleMessages } from "@/lib/moderation.functions";
import { banDurations, banScopeLabel, banDurationLabel } from "@/lib/moderation-rules";
export const Route = createFileRoute("/_authenticated/admin-moderation")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { player?: string } => typeof s["player"] === "string" && /^[0-9a-f-]{36}$/i.test(s["player"]) ? { player: s["player"] } : {},
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(moderationQuery(context.user.id))]); },
  head: () => gameHead("Administrator nəzarəti", "CLAN.AZ qrup və hücum döyüşü mesajları, çat banları, forum təsdiqi və şəxsi yazışma yoxlaması."),
  component: Page,
});
const banTime = (value: string) => new Date(value).toLocaleString("az-AZ", { timeZone: "Asia/Baku", hourCycle: "h23" });
function Page() {
  const { player: initialPlayer } = Route.useSearch();
  const { user } = Route.useRouteContext(); const { data } = useSuspenseQuery(moderationQuery(user.id));
  const cache = useQueryClient(); const action = useServerFn(moderationAction); const mailAction = useServerFn(reviewMail);
  const giveBan = useServerFn(giveCommunicationBan); const revokeBan = useServerFn(revokeCommunicationBan); const clearChat = useServerFn(clearGeneralChat); const unflood = useServerFn(unblockFlood);
  const [seconds, setSeconds] = useState<3600 | 10800 | 86400 | 259200 | 604800>(3600);
  const [scope, setScope] = useState<"chat" | "mail" | "both">("both"); const [reason, setReason] = useState("");
  const [tab, setTab] = useState<"chat" | "bans" | "audit" | "forum" | "mail" | "events" | "group" | "attack">(initialPlayer ? "bans" : "chat");
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState(""); const [target, setTarget] = useState(initialPlayer ?? "");
  const [mailLogin, setMailLogin] = useState(""); const [mail, setMail] = useState<Awaited<ReturnType<typeof mailAction>>>([]);
  const player = (id: string) => <PlayerName player={data.players.find(p => p.id === id)} />;
  async function execute(operation: () => Promise<unknown>) {
    if (busy) return; setBusy(true); setMessage("");
    try { await operation(); await Promise.all([cache.invalidateQueries({ queryKey: ["moderation"] }), cache.invalidateQueries({ queryKey: ["violations"] }), cache.invalidateQueries({ queryKey: ["chat"] })]); setMessage("Əməliyyat yerinə yetirildi"); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Əməliyyat alınmadı"); } finally { setBusy(false); }
  }
  async function run(input: Parameters<typeof action>[0]["data"]) {
    if (busy) return; setBusy(true); setMessage("");
    try { await action({ data: input }); await Promise.all([cache.invalidateQueries({ queryKey: ["moderation"] }),cache.invalidateQueries({ queryKey: ["chat"] }),cache.invalidateQueries({ queryKey: ["clan-chat"] }),cache.invalidateQueries({ queryKey: ["community"] })]); setMessage("Əməliyyat yerinə yetirildi"); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Əməliyyat alınmadı"); } finally { setBusy(false); }
  }
  return <GameShell userId={user.id}><h1 className="wap-title">Administrator nəzarəti</h1>
    <div className="flex flex-wrap gap-3 p-2">{([{ value: "chat", label: "Çat" },{ value: "group", label: "Qrup döyüşü mesajları" },{ value: "attack", label: "Hücum döyüşü mesajları" },{ value: "bans", label: "Banlar" },{ value: "audit", label: "Ban qeydləri" },{ value: "forum", label: "Forum" },{ value: "mail", label: "Məktublar" },{ value: "events", label: "Pozuntular" }] as const).map(t => <Button key={t.value} variant="ghost" className="game-text-link" aria-pressed={tab === t.value} onClick={() => { setTab(t.value); setMessage(""); }}>{t.label}</Button>)}</div>
    {(tab === "group" || tab === "attack") && <Suspense fallback={null}><BattleMessages key={tab} group={tab === "group"} userId={user.id} player={player} /></Suspense>}
    {message && <p role="status" className="game-flash">{message}</p>}
    {tab === "chat" && <><GameRow><Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => { if (window.confirm("Ümumi çatın bütün mesajları silinsin?")) void execute(() => clearChat()); }}>Çatı ümumi sil</Button></GameRow>{data.messages.map(m => <article key={m.id} className="forum-post"><b>{player(m.user_id)}</b> ({m.channel === "chat_messages" ? "Ümumi" : m.channel === "clan_chat_messages" ? "Klan" : "Zombi"})<p>{m.body}</p><Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => { if (window.confirm("Mesaj silinsin?")) void run({ action: "delete", id: m.id, channel: m.channel }); }}>Sil</Button> | <Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => { setTarget(m.user_id); setScope("chat"); setTab("bans"); }}>Ban ver</Button></article>)}</>}
    {tab === "bans" && <><form className="community-form" onSubmit={e => { e.preventDefault(); if (target) void execute(() => giveBan({ data: { player: target, seconds, scope, reason } })); }}><label>Oyunçu<select className="wap-select" aria-label="Ban ediləcək oyunçu" value={target} required onChange={e => setTarget(e.target.value)}><option value="">Oyunçu seçin</option>{data.players.map(p => <option key={p.id} value={p.id}>{p.login}</option>)}</select></label><label>Ban bölməsi<select className="wap-select" value={scope} onChange={e => { const v = e.target.value; if (v === "chat" || v === "mail" || v === "both") setScope(v); }}><option value="both">Çat və şəxsi mesaj</option><option value="chat">Yalnız çat</option><option value="mail">Yalnız şəxsi mesaj</option></select></label><label>Müddət<select className="wap-select" value={seconds} onChange={e => { const selected = banDurations.find(d => d.seconds === Number(e.target.value)); if (selected) setSeconds(selected.seconds); }}>{banDurations.map(d => <option key={d.seconds} value={d.seconds}>{d.label}</option>)}</select></label><label>Səbəb<textarea className="wap-input" value={reason} onChange={e => setReason(e.target.value)} required maxLength={500} /></label><Button variant="wap" disabled={busy || !reason.trim()}>Ban ver</Button></form>{data.bans.filter(b => !b.revoked_at && Date.parse(b.until_at) > data.serverNow).map(b => <GameRow key={b.id}>{player(b.user_id)} — {banScopeLabel(b.scope)}, {banDurationLabel(b.duration_seconds)}<br />Səbəb: {b.reason}<br />Bitir: {new Date(b.until_at).toLocaleString("az-AZ", { timeZone: "Asia/Baku", hourCycle: "h23" })}<Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => execute(() => revokeBan({ data: { id: b.id } }))}>Banı aç</Button></GameRow>)}</>}
    {tab === "forum" && <>{data.topics.length === 0 && <p className="game-flash">Təsdiq gözləyən mövzu yoxdur.</p>}{data.topics.map(t => <article className="forum-post" key={t.id}><b>{t.title}</b> — {player(t.user_id)}<p>{t.body}</p><Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run({ action: "approve", id: t.id })}>Təsdiq et</Button> | <Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run({ action: "reject", id: t.id })}>Rədd et</Button></article>)}</>}
    {tab === "mail" && <><form className="community-form" onSubmit={async e => { e.preventDefault(); if (busy) return; if (!target) { setMessage("Bu ləqəbdə oyunçu tapılmadı"); return; } setBusy(true); setMail([]); try { setMail(await mailAction({ data: { player: target } })); } catch (error) { setMessage(error instanceof Error ? error.message : "Məktublar açılmadı"); } finally { setBusy(false); } }}><input className="wap-input" aria-label="Məktubları yoxlanılan oyunçunun ləqəbi" placeholder="Ləqəbi yazın" required value={mailLogin} onChange={e => { const v = e.target.value; setMailLogin(v); setTarget(data.players.find(p => p.login.toLowerCase() === v.trim().toLowerCase())?.id ?? ""); setMail([]); }} /><Button variant="wap" disabled={busy}>Məktublara bax</Button></form>{mail.map(m => <article className="forum-post" key={m.id}><b>{m.sender} → {m.recipient}</b><div>{new Date(m.created_at).toLocaleString("az-AZ", { timeZone: "Asia/Baku", hourCycle: "h23" })}</div><p className="whitespace-pre-wrap break-words">{m.body}</p></article>)}</>}
    {tab === "audit" && (data.bans.length === 0 ? <p className="game-flash">Ban qeydi yoxdur.</p> : [...data.bans].sort((x, y) => y.created_at.localeCompare(x.created_at)).slice(0, 100).map(b => <article className="forum-post" key={b.id}>
      <b>{b.created_by ? player(b.created_by) : "Sistem"} → {player(b.user_id)}</b>
      <div>{banScopeLabel(b.scope)}, {banDurationLabel(b.duration_seconds)}</div>
      <div>Verildi: {banTime(b.created_at)}</div>
      <p className="whitespace-pre-wrap break-words">Səbəb: {b.reason}</p>
      {b.revoked_at ? <div>Açıldı: {banTime(b.revoked_at)} — {b.revoked_by ? player(b.revoked_by) : "Administrator"}</div> : <div>{Date.parse(b.until_at) > data.serverNow ? "Aktivdir, bitir" : "Bitib"}: {banTime(b.until_at)}</div>}
    </article>))}
    {tab === "events" && data.bots.map(b => <article className="forum-post" key={b.id}>{player(b.user_id)} — <b>Bot şübhəsi</b><p>{b.note}</p><p>{new Date(b.created_at).toLocaleString("az-AZ", { timeZone: "Asia/Baku", hour12: false })}</p></article>)}
    {tab === "events" && data.floods.map(f => <article className="forum-post" key={f.id}>{player(f.user_id)} — Sürətli klik ({f.level === 2 ? "30 dəq blok" : "5 san gözləmə"})<p>IP: {f.ip ?? "naməlum"} · {new Date(f.created_at).toLocaleString("az-AZ", { timeZone: "Asia/Baku", hour12: false })}</p><Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => execute(() => unflood({ data: { player: f.user_id } }))}>Bandan aç</Button></article>)}
    {tab === "events" && data.events.map(e => <article className="forum-post" key={e.id}>{player(e.user_id)} — {e.reason}<p>{e.body}</p></article>)}
    <GameRow><Link to="/admin">Admin panel</Link></GameRow>
  </GameShell>;
}

function BattleMessages({ group, userId, player }: { group: boolean; userId: string; player: (id: string) => React.ReactNode }) {
  const [page, setPage] = useState(0);
  const read = useServerFn(readBattleMessages);
  const { data, refetch, isFetching } = useSuspenseQuery({ queryKey: ["admin-battle-messages", userId, group, page], queryFn: () => read({ data: { group, page } }), staleTime: 15000 });
  return <>
    <GameRow><Button variant="ghost" className="game-text-link" disabled={isFetching} onClick={() => void refetch()}>Səhifəni yenilə</Button></GameRow>
    {data.rows.length === 0 && <p className="game-flash">Döyüş mesajı yoxdur.</p>}
    {data.rows.map(m => <article key={m.id} className="forum-post"><b>{player(m.user_id)}</b><div>{new Date(m.created_at).toLocaleString("az-AZ", { timeZone: "Asia/Baku", hourCycle: "h23" })} · <Link to="/pvp/$id" params={{ id: m.battle_id }}>Döyüş otağı</Link></div><p className="whitespace-pre-wrap break-words">{m.body}</p></article>)}
    <GameRow><Button variant="ghost" className="game-text-link" disabled={page === 0 || isFetching} onClick={() => setPage(p => p - 1)}>Əvvəlki</Button> {page + 1} <Button variant="ghost" className="game-text-link" disabled={!data.hasMore || isFetching} onClick={() => setPage(p => p + 1)}>Sonrakı</Button></GameRow>
  </>;
}