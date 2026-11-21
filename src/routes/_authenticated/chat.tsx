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
import { chatQuery, profileQuery, gameHead } from "@/lib/game-data";
import { sendMessage } from "@/lib/game.functions";
import { membershipQuery, clanChatQuery } from "@/lib/clans-data";
import { SmileyText } from "@/components/smiley-text";
import { smileysQuery } from "@/lib/smileys-data";
import { isAdminQuery } from "@/lib/items-data";
import { moderationAction, clearGeneralChat } from "@/lib/moderation.functions";
import { adminBanAndRelease } from "@/lib/game-ban.functions";

export const Route = createFileRoute("/_authenticated/chat")({
  staticData: { sitemap: false }, loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(chatQuery), context.queryClient.ensureQueryData(smileysQuery)]); }, head: () => gameHead("Çat Söhbət", "CLAN.AZ döyüşçülərinin ümumi söhbəti."), component: Chat });
function Chat() {
  const { user } = Route.useRouteContext();
  const { data: p } = useSuspenseQuery(profileQuery(user.id));
  const { data: isAdmin } = useQuery(isAdminQuery(user.id));
  const moderate = useServerFn(moderationAction);
  const clearChat = useServerFn(clearGeneralChat);
  const [color, setColor] = useState<MessageColor>("normal");
  const { data: messages } = useSuspenseQuery(chatQuery);
  const { data: membership } = useQuery(membershipQuery(user.id));
  const { data: clanMessages = [] } = useQuery(clanChatQuery(membership?.clan_id));
  const [channel, setChannel] = useState<"general" | "clan">("general");
  const input = useRef<HTMLInputElement>(null);
  const shown = channel === "clan" ? clanMessages : messages;
  const cache = useQueryClient(); const send = useServerFn(sendMessage);
  const [body, setBody] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const sending = useMutation({
    mutationFn: (data: { body: string; color: MessageColor; clan?: string }) => send({ data }),
    onSuccess: (result, sent) => {
      if (!result.ok) { setError(result.message ?? "Çatda yazmağınız ban olunub"); return; }
      setBody(current => current === sent.body ? "" : current);
      const key = sent.clan ? ["clan-chat", sent.clan] : ["chat"];
      // Show only server-accepted messages, never locally bypass moderation.
      cache.setQueryData<typeof messages>(key, current => [{
        id: crypto.randomUUID(), user_id: user.id, body: sent.body.trim(),
        message_color: sent.color, created_at: new Date().toISOString(),
        profiles: { id: p.id, login: p.login, level: p.level, side: p.side },
      }, ...(current ?? [])].slice(0, 50));
      void cache.invalidateQueries({ queryKey: key }).catch(() => {});
    },
    onError: err => setError(err instanceof Error ? err.message : "Göndərilmədi"),
  });
  return <GameShell userId={user.id}>
    {isAdmin && <div className="game-inset"><Button variant="ghost" className="game-text-link" disabled={busy} onClick={async () => { if (busy || !window.confirm("Ümumi çatın bütün mesajları silinsin?")) return; setBusy(true); setError(""); try { await clearChat(); await cache.invalidateQueries({ queryKey: ["chat"] }); } catch (e) { setError(e instanceof Error ? e.message : "Çat silinmədi"); } finally { setBusy(false); } }}>Çatı ümumi sil</Button></div>}
    <div className="game-chat-tabs"><Button variant="ghost" className="game-text-link" onClick={() => cache.invalidateQueries({ queryKey: channel === "clan" ? ["clan-chat"] : ["chat"] })}>Yenile</Button> | <Button variant="ghost" className="game-text-link" onClick={() => { setChannel("general"); setError(""); }}>Ümumi</Button> | <Button variant="ghost" className="game-text-link" onClick={() => { if (membership) { setChannel("clan"); setError(""); } else setError("Heç bir klana üzv deyil"); }}>Klan</Button></div>
    <form className="game-chat-form" onSubmit={e => { e.preventDefault(); if (!body.trim() || busy || sending.isPending) return; if (channel === "clan" && !membership) { setError("Heç bir klana üzv deyil"); return; } setError(""); sending.mutate({ body, color: isVip(p.vip_until) ? color : "normal", ...(channel === "clan" && membership ? { clan: membership.clan_id } : {}) }); }}>
      <input ref={input} aria-label="Mesaj" value={body} onChange={e => setBody(e.target.value)} maxLength={500} required />
      <MessageColorSelect until={p.vip_until} value={color} onChange={setColor} />
      <Button variant="wap" type="submit" disabled={busy || sending.isPending}>Göndər</Button>
      {error && <p role="alert" className="wap-error">{error}</p>}
    </form>
    <div className="game-chat-messages">{shown.map(m => <ChatLine key={m.id} m={m} level={p.level} isAdmin={!!isAdmin} busy={busy} channel={channel} setError={setError} setBody={setBody} input={input} moderate={moderate} cache={cache} />)}</div>
  </GameShell>;
}
// Shared formatters and memoized rows keep long chat scrolling smooth on phones.
const dayFormat = new Intl.DateTimeFormat("en-GB");
const timeFormat = new Intl.DateTimeFormat("az-AZ", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Baku" });
type ChatMsg = { id: string; user_id: string; body: string; message_color: string; created_at: string; profiles: { id: string; login: string; level: number; side: string } | null };
type LineProps = { m: ChatMsg; level: number; isAdmin: boolean; busy: boolean; channel: "general" | "clan"; setError: (v: string) => void; setBody: (f: (cur: string) => string) => void; input: React.RefObject<HTMLInputElement | null>; moderate: (a: { data: { action: "delete"; id: string; channel: "clan_chat_messages" | "chat_messages" } }) => Promise<unknown>; cache: ReturnType<typeof useQueryClient> };
const ChatLine = memo(function ChatLine({ m, level, isAdmin, busy, channel, setError, setBody, input, moderate, cache }: LineProps): ReactNode {
  const banRelease = useServerFn(adminBanAndRelease);
  return <article className="game-inset game-message">[<Link to="/warrior" search={{ id: m.user_id }}>i</Link>] <Button variant="ghost" className={`game-text-link ${m.profiles?.side === "vampir" ? "game-vampire-name" : "game-player-name"}`} onClick={() => { if (!m.profiles?.login) return; setBody(cur => `${m.profiles!.login}, ${cur}`); input.current?.focus(); }}><PlayerName player={m.profiles} /></Button> ({dayFormat.format(new Date(m.created_at)).replaceAll("/", ".")} | {timeFormat.format(new Date(m.created_at))}) » <span className={messageColorClass(m.message_color)}><SmileyText text={m.body} /></span> <Button variant="ghost" aria-label={`${m.profiles?.login ?? "Oyunçu"} mesajına şikayət et`} className="game-text-link" onClick={async () => { if (level < 5) { setError("Şikayət etmək üçün minimum 5 lvl olmalısınız"); return; } if (!window.confirm("Bu mesaj adminə şikayət edilsin?\nDiqqət: boş yerə şikayət edən özü oyunda cəzalandırılacaq!")) return; const { error: e } = await supabase.rpc("report_chat_message", { _id: m.id, _channel: channel }); if (e) setError(e.message); else toast("Şikayət adminə göndərildi"); }}>[x]</Button>{isAdmin && <><Button variant="ghost" className="game-text-link" disabled={busy} onClick={async () => { if (!window.confirm("Mesaj silinsin?")) return; try { await moderate({ data: { action: "delete", id: m.id, channel: channel === "clan" ? "clan_chat_messages" : "chat_messages" } }); await cache.invalidateQueries({ queryKey: channel === "clan" ? ["clan-chat"] : ["chat"] }); } catch (e) { setError(e instanceof Error ? e.message : "Silinmədi"); } }}> [Sil]</Button><Link to="/admin-moderation" search={{ player: m.user_id }}> [Ban]</Link><Button variant="ghost" className="game-text-link" disabled={busy} onClick={async () => { if (!window.confirm(`${m.profiles?.login ?? "Oyunçu"} IP və brauzer üzrə banlansın və ləqəbi silinsin?\nEyni IP-dəki digər oyunçular da bloklana bilər.`)) return; try { await banRelease({ data: { player: m.user_id } }); await cache.invalidateQueries(); toast("Ban verildi, ləqəb azad edildi"); } catch (e) { setError(e instanceof Error ? e.message : "Ban verilmədi"); } }}> [IP Ban + Sil]</Button></>}</article>;
});
