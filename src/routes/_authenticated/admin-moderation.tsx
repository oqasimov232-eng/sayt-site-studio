import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { GameShell, GameRow } from "@/components/game-shell";
import { Button } from "@/components/ui/button";
import { PlayerName } from "@/components/player-name";
import { gameHead, profileQuery } from "@/lib/game-data";
import { moderationQuery } from "@/lib/moderation-data";
import { moderationAction, reviewMail } from "@/lib/moderation.functions";
export const Route = createFileRoute("/_authenticated/admin-moderation")({
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(moderationQuery(context.user.id))]); },
  head: () => gameHead("Administrator nəzarəti", "CLAN.AZ çat banları, mesaj nəzarəti, forum təsdiqi və şəxsi yazışma yoxlaması."),
  component: Page,
});
function Page() {
  const { user } = Route.useRouteContext(); const { data } = useSuspenseQuery(moderationQuery(user.id));
  const cache = useQueryClient(); const action = useServerFn(moderationAction); const mailAction = useServerFn(reviewMail);
  const [tab, setTab] = useState<"chat" | "bans" | "forum" | "mail" | "events">("chat");
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState(""); const [target, setTarget] = useState("");
  const [mail, setMail] = useState<Awaited<ReturnType<typeof mailAction>>>([]);
  const player = (id: string) => <PlayerName player={data.players.find(p => p.id === id)} />;
  async function run(input: Parameters<typeof action>[0]["data"]) {
    if (busy) return; setBusy(true); setMessage("");
    try { await action({ data: input }); await Promise.all([cache.invalidateQueries({ queryKey: ["moderation"] }),cache.invalidateQueries({ queryKey: ["chat"] }),cache.invalidateQueries({ queryKey: ["clan-chat"] }),cache.invalidateQueries({ queryKey: ["community"] })]); setMessage("Əməliyyat yerinə yetirildi"); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Əməliyyat alınmadı"); } finally { setBusy(false); }
  }
  return <GameShell userId={user.id}><h1 className="wap-title">Administrator nəzarəti</h1>
    <div className="flex flex-wrap gap-3 p-2">{([{ value: "chat", label: "Çat" },{ value: "bans", label: "Banlar" },{ value: "forum", label: "Forum" },{ value: "mail", label: "Məktublar" },{ value: "events", label: "Pozuntular" }] as const).map(t => <Button key={t.value} variant="ghost" className="game-text-link" aria-pressed={tab === t.value} onClick={() => { setTab(t.value); setMessage(""); }}>{t.label}</Button>)}</div>
    {message && <p role="status" className="game-flash">{message}</p>}
    {tab === "chat" && data.messages.map(m => <article key={m.id} className="forum-post"><b>{player(m.user_id)}</b> ({m.channel === "chat_messages" ? "Ümumi" : m.channel === "clan_chat_messages" ? "Klan" : "Zombi"})<p>{m.body}</p><Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => { if (window.confirm("Mesaj silinsin?")) void run({ action: "delete", id: m.id, channel: m.channel }); }}>Sil</Button> | <Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run({ action: "ban", id: m.user_id })}>1 saat ban</Button></article>)}
    {tab === "bans" && <><form className="community-form" onSubmit={e => { e.preventDefault(); if (target) void run({ action: "ban", id: target }); }}><select className="wap-select" aria-label="Ban ediləcək oyunçu" value={target} required onChange={e => setTarget(e.target.value)}><option value="">Oyunçu seçin</option>{data.players.map(p => <option key={p.id} value={p.id}>{p.login}</option>)}</select><Button variant="wap" disabled={busy}>1 saat ban</Button></form>{data.bans.filter(b => Date.parse(b.until_at) > data.serverNow).map(b => <GameRow key={b.user_id}>{player(b.user_id)} — {b.reason}<Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run({ action: "unban", id: b.user_id })}>Banı aç</Button></GameRow>)}</>}
    {tab === "forum" && <>{data.topics.length === 0 && <p className="game-flash">Təsdiq gözləyən mövzu yoxdur.</p>}{data.topics.map(t => <article className="forum-post" key={t.id}><b>{t.title}</b> — {player(t.user_id)}<p>{t.body}</p><Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run({ action: "approve", id: t.id })}>Təsdiq et</Button> | <Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run({ action: "reject", id: t.id })}>Rədd et</Button></article>)}</>}
    {tab === "mail" && <><form className="community-form" onSubmit={async e => { e.preventDefault(); if (!target || busy) return; setBusy(true); setMail([]); try { setMail(await mailAction({ data: { player: target } })); } catch (error) { setMessage(error instanceof Error ? error.message : "Məktublar açılmadı"); } finally { setBusy(false); } }}><select className="wap-select" aria-label="Məktubları yoxlanılan oyunçu" value={target} required onChange={e => { setTarget(e.target.value); setMail([]); }}><option value="">Oyunçu seçin</option>{data.players.map(p => <option key={p.id} value={p.id}>{p.login}</option>)}</select><Button variant="wap" disabled={busy}>Məktublara bax</Button></form>{mail.map(m => <article className="forum-post" key={m.id}><b>{m.sender} → {m.recipient}</b><div>{new Date(m.created_at).toLocaleString("az-AZ", { timeZone: "Asia/Baku", hourCycle: "h23" })}</div><p className="whitespace-pre-wrap break-words">{m.body}</p></article>)}</>}
    {tab === "events" && data.events.map(e => <article className="forum-post" key={e.id}>{player(e.user_id)} — {e.reason}<p>{e.body}</p></article>)}
    <GameRow><Link to="/admin">Admin panel</Link></GameRow>
  </GameShell>;
}