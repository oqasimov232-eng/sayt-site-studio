import { MessageColorSelect } from "@/components/message-color-select";
import { isVip, messageColorClass, type MessageColor } from "@/lib/vip-rules";
import { PlayerName } from "@/components/player-name";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient, useQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, useRef, memo, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GameShell } from "@/components/game-shell";
import { profileQuery, gameHead } from "@/lib/game-data";
import { sendMessage } from "@/lib/game.functions";
import { membershipQuery } from "@/lib/clans-data";
import { ChatItemProvider, ChatItemText } from "@/components/chat-item-text";
import { smileysQuery } from "@/lib/smileys-data";
import { SmileyCodesProvider } from "@/components/smiley-text";
import { myRolesQuery } from "@/lib/staff-data";
import { canModerate } from "@/lib/staff-rules";
import { moderationAction, clearGeneralChat } from "@/lib/moderation.functions";
import { chatPageQuery } from "@/lib/chat-pages";
import { CHAT_MIN_LEVEL } from "@/lib/list-rules";
import { GamePagination } from "@/components/game-pagination";
import { adminBanAndRelease } from "@/lib/game-ban.functions";

export const Route = createFileRoute("/_authenticated/chat")({
  staticData: { sitemap: false }, loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(profileQuery(context.user.id)),
      context.queryClient.ensureQueryData(chatPageQuery()),
      context.queryClient.prefetchQuery(smileysQuery),
    ]);
  }, head: () => gameHead("Çat Söhbət", "CLAN.AZ döyüşçülərinin ümumi söhbəti."), component: Chat });
function Chat() {
  const { user } = Route.useRouteContext();
  const { data: p } = useSuspenseQuery(profileQuery(user.id));
  const { data: roles } = useQuery(myRolesQuery(user.id)); const isAdmin = roles?.includes("admin") ?? false; const isStaff = canModerate(roles ?? []);
  const moderate = useServerFn(moderationAction);
  const clearChat = useServerFn(clearGeneralChat);
  const [color, setColor] = useState<MessageColor>("normal");
  const { data: membership } = useQuery(membershipQuery(user.id));
  const [channel, setChannel] = useState<"general" | "clan">("general");
  const [page, setPage] = useState(1);
  const { data: chatPage, isPlaceholderData } = useQuery(chatPageQuery(page, channel === "clan" ? membership?.clan_id : undefined));
  const input = useRef<HTMLInputElement>(null);
  const shown = chatPage?.messages ?? [];
  const cache = useQueryClient(); const send = useServerFn(sendMessage);
  const [body, setBody] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const sending = useMutation({
    mutationFn: (data: { body: string; color: MessageColor; clan?: string }) => send({ data }),
    onSuccess: (result, sent) => {
      if (!result.ok) { setError(result.message ?? "Çatda yazmağınız ban olunub"); return; }
      setBody(current => current === sent.body ? "" : current);
      const key = sent.clan ? ["clan-chat"] : ["chat"];
      setPage(1);
      void cache.invalidateQueries({ queryKey: key }).catch(() => {});
    },
    onError: err => setError(err instanceof Error ? err.message : "Göndərilmədi"),
  });
  return <GameShell userId={user.id}>
    {isAdmin && <div className="game-inset"><Button variant="ghost" className="game-text-link" disabled={busy} onClick={async () => { if (busy || !window.confirm("Ümumi çatın bütün mesajları silinsin?")) return; setBusy(true); setError(""); try { await clearChat(); await cache.cancelQueries({ queryKey: ["chat"] }); cache.setQueriesData({ queryKey: ["chat", "page"] }, { messages: [], pages: 1 }); if (channel === "general") setPage(1); await cache.invalidateQueries({ queryKey: ["chat"] }); } catch (e) { setError(e instanceof Error ? e.message : "Çat silinmədi"); } finally { setBusy(false); } }}>Çatı ümumi sil</Button></div>}
    <div className="game-inset">
      <b>Yeni! Döyüşümüz TikTok-da!</b><br />
      <a href="https://vt.tiktok.com/ZSGapBemp/" target="_blank" rel="noopener noreferrer">Videonu izlə</a><br />
      Videonu bəyənib şərh yazan hər kəsə <b>50 Brilliant hədiyyə!</b><br />
      Hədiyyə üçün Adminə yazın.
    </div>
    <div className="game-chat-tabs"><Button variant="ghost" className="game-text-link" onClick={() => cache.invalidateQueries({ queryKey: channel === "clan" ? ["clan-chat"] : ["chat"] })}>Yenile</Button> | <Button variant="ghost" className="game-text-link" onClick={() => { setChannel("general"); setPage(1); setError(""); }}>Ümumi</Button> | <Button variant="ghost" className="game-text-link" onClick={() => { if (membership) { setChannel("clan"); setPage(1); setError(""); } else setError("Heç bir klana üzv deyil"); }}>Klan</Button></div>
    <form className="game-chat-form" onSubmit={e => { e.preventDefault(); if (p.level < CHAT_MIN_LEVEL && !isAdmin) { setError("Çatda yazmaq üçün minimum 3 lvl olmalısınız"); return; } if (!body.trim() || busy || sending.isPending) return; if (channel === "clan" && !membership) { setError("Heç bir klana üzv deyil"); return; } setError(""); sending.mutate({ body, color: isVip(p.vip_until) ? color : "normal", ...(channel === "clan" && membership ? { clan: membership.clan_id } : {}) }); }}>
      <input ref={input} aria-label="Mesaj" value={body} onChange={e => setBody(e.target.value)} maxLength={500} required />
      <MessageColorSelect until={p.vip_until} value={color} onChange={setColor} />
      <Button variant="wap" type="submit" disabled={busy || sending.isPending}>Göndər</Button>
      {error && <p role="alert" className="wap-error">{error}</p>}
    </form>
    <SmileyCodesProvider><ChatItemProvider messages={shown} userId={user.id}><div className="game-chat-messages" aria-busy={isPlaceholderData} style={isPlaceholderData ? { opacity: 0.45 } : undefined}>{chatPage ? shown.map(m => <ChatLine key={m.id} m={m} level={p.level} isAdmin={isAdmin} isStaff={isStaff} busy={busy} channel={channel} setError={setError} setBody={setBody} input={input} moderate={moderate} cache={cache} />) : null}</div></ChatItemProvider></SmileyCodesProvider>
    {chatPage && <GamePagination classic page={page} pages={chatPage.pages} onChange={setPage} />}
  </GameShell>;
}
// Shared formatters and memoized rows keep long chat scrolling smooth on phones.
const dayFormat = new Intl.DateTimeFormat("en-GB");
const timeFormat = new Intl.DateTimeFormat("az-AZ", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Baku" });
type ChatMsg = { id: string; user_id: string; body: string; message_color: string; created_at: string; system_link?: string | null; profiles: { id: string; login: string; level: number; side: string } | null };
type LineProps = { m: ChatMsg; level: number; isAdmin: boolean; isStaff: boolean; busy: boolean; channel: "general" | "clan"; setError: (v: string) => void; setBody: (f: (cur: string) => string) => void; input: React.RefObject<HTMLInputElement | null>; moderate: (a: { data: { action: "delete"; id: string; channel: "clan_chat_messages" | "chat_messages" } }) => Promise<unknown>; cache: ReturnType<typeof useQueryClient> };
const ChatLine = memo(function ChatLine({ m, level, isAdmin, isStaff, busy, channel, setError, setBody, input, moderate, cache }: LineProps): ReactNode {
  const banRelease = useServerFn(adminBanAndRelease);
  if (m.system_link === "arena") return <article className="game-inset game-message"><b>Sistem</b> ({dayFormat.format(new Date(m.created_at)).replaceAll("/", ".")} | {timeFormat.format(new Date(m.created_at))}) » {m.body} <Link to="/castles/arena">Qalaya get</Link></article>;
  return <article className="game-inset game-message">[<Link to="/warrior" search={{ id: m.user_id }}>i</Link>] <Button variant="ghost" className={`game-text-link ${m.profiles?.side === "vampir" ? "game-vampire-name" : "game-player-name"}`} onClick={() => { const login = m.profiles?.login; if (!login) return; setBody(cur => `${login}, ${cur}`); input.current?.focus(); }}><PlayerName player={m.profiles} /></Button> ({dayFormat.format(new Date(m.created_at)).replaceAll("/", ".")} | {timeFormat.format(new Date(m.created_at))}) » <span className={messageColorClass(m.message_color)}>{(() => { const mt = /^([^\s,]{2,30}), /.exec(m.body); return mt ? <><b className="chat-mention">{mt[1]}</b>, <ChatItemText text={m.body.slice(mt[0].length)} messageId={m.id} /></> : <ChatItemText text={m.body} messageId={m.id} />; })()}</span> <Button variant="ghost" aria-label={`${m.profiles?.login ?? "Oyunçu"} mesajına şikayət et`} className="game-text-link" onClick={async () => { if (level < 5) { setError("Şikayət etmək üçün minimum 5 lvl olmalısınız"); return; } if (!window.confirm("Bu mesaj adminə şikayət edilsin?\nDiqqət: boş yerə şikayət edən özü oyunda cəzalandırılacaq!")) return; const { error: e } = await supabase.rpc("report_chat_message", { _id: m.id, _channel: channel }); if (e) setError(e.message); else toast("Şikayət adminə göndərildi"); }}>[x]</Button>{isStaff && <><Button variant="ghost" className="game-text-link" disabled={busy} onClick={async () => { if (!window.confirm("Mesaj silinsin?")) return; try { await moderate({ data: { action: "delete", id: m.id, channel: channel === "clan" ? "clan_chat_messages" : "chat_messages" } }); await cache.invalidateQueries({ queryKey: channel === "clan" ? ["clan-chat"] : ["chat"] }); } catch (e) { setError(e instanceof Error ? e.message : "Silinmədi"); } }}> [Sil]</Button>{isAdmin ? <Link to="/admin-moderation" search={{ player: m.user_id }}> [Ban]</Link> : <Link to="/moderator" search={{ player: m.user_id }}> [Ban]</Link>}{isAdmin && <Button variant="ghost" className="game-text-link" disabled={busy} onClick={async () => { if (!window.confirm(`${m.profiles?.login ?? "Oyunçu"} telefonu (cihaz kodu) üzrə banlansın və ləqəbi silinsin?\nIP-yə toxunulmur, digər oyunçular bloklanmır.`)) return; try { await banRelease({ data: { player: m.user_id } }); await cache.invalidateQueries(); toast("Ban verildi, ləqəb azad edildi"); } catch (e) { setError(e instanceof Error ? e.message : "Ban verilmədi"); } }}> [Cihaz Ban + Sil]</Button>}</>}</article>;
});
