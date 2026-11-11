import { MessageColorSelect } from "@/components/message-color-select";
import { isVip, messageColorClass, type MessageColor } from "@/lib/vip-rules";
import { PlayerName } from "@/components/player-name";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { GameShell } from "@/components/game-shell";
import { chatQuery, profileQuery, gameHead } from "@/lib/game-data";
import { sendMessage } from "@/lib/game.functions";
import { membershipQuery, clanChatQuery } from "@/lib/clans-data";
import { SmileyText } from "@/components/smiley-text";
import { smileysQuery } from "@/lib/smileys-data";
import { isAdminQuery } from "@/lib/items-data";
import { moderationAction, clearGeneralChat } from "@/lib/moderation.functions";

export const Route = createFileRoute("/_authenticated/chat")({ loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(chatQuery), context.queryClient.ensureQueryData(smileysQuery)]); }, head: () => gameHead("Çat Söhbət", "CLAN.AZ döyüşçülərinin ümumi söhbəti."), component: Chat });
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
  return <GameShell userId={user.id}>
    {isAdmin && <div className="game-inset"><Button variant="ghost" className="game-text-link" disabled={busy} onClick={async () => { if (busy || !window.confirm("Ümumi çatın bütün mesajları silinsin?")) return; setBusy(true); setError(""); try { await clearChat(); await cache.invalidateQueries({ queryKey: ["chat"] }); } catch (e) { setError(e instanceof Error ? e.message : "Çat silinmədi"); } finally { setBusy(false); } }}>Çatı ümumi sil</Button></div>}
    <div className="game-chat-tabs"><Button variant="ghost" className="game-text-link" onClick={() => cache.invalidateQueries({ queryKey: channel === "clan" ? ["clan-chat"] : ["chat"] })}>Yenile</Button> | <Button variant="ghost" className="game-text-link" onClick={() => { setChannel("general"); setError(""); }}>Ümumi</Button> | <Button variant="ghost" className="game-text-link" onClick={() => { if (membership) { setChannel("clan"); setError(""); } else setError("Heç bir klana üzv deyil"); }}>Klan</Button></div>
    <form className="game-chat-form" onSubmit={async e => { e.preventDefault(); if (!body.trim() || busy) return; if (channel === "clan" && !membership) { setError("Heç bir klana üzv deyil"); return; } setBusy(true); setError(""); try { const result = await send({ data: { body, color: isVip(p.vip_until) ? color : "normal", ...(channel === "clan" && membership ? { clan: membership.clan_id } : {}) } }); setBody(""); if (!result.ok) setError(result.message ?? "Çatda yazmağınız ban olunub"); await cache.invalidateQueries({ queryKey: channel === "clan" ? ["clan-chat"] : ["chat"] }); } catch (err) { setError(err instanceof Error ? err.message : "Göndərilmədi"); } finally { setBusy(false); } }}>
      <input ref={input} aria-label="Mesaj" value={body} onChange={e => setBody(e.target.value)} maxLength={500} required />
      <MessageColorSelect until={p.vip_until} value={color} onChange={setColor} />
      <Button variant="wap" type="submit" disabled={busy}>{busy ? "Gözləyin..." : "Göndər"}</Button>
      {error && <p role="alert" className="wap-error">{error}</p>}
    </form>
    <div className="game-chat-messages">{shown.map(m => <article className="game-inset game-message" key={m.id}>[<Link to="/warrior" search={{ id: m.user_id }}>i</Link>] <Link className={m.profiles?.side === "vampir" ? "game-vampire-name" : "game-player-name"} to="/warrior" search={{ id: m.user_id }}><PlayerName player={m.profiles} /></Link> ({new Date(m.created_at).toLocaleDateString("en-GB").replaceAll("/", ".")} | {new Date(m.created_at).toLocaleTimeString("az-AZ", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Baku" })}) » <span className={messageColorClass(m.message_color)}><SmileyText text={m.body} /></span> <Button variant="ghost" aria-label={`${m.profiles?.login ?? "Oyunçu"} oyunçusuna cavab yaz`} className="game-text-link" onClick={() => { if (!m.profiles?.login) return; setBody(`${m.profiles.login}, `); input.current?.focus(); }}>[x]</Button>{isAdmin && <><Button variant="ghost" className="game-text-link" disabled={busy} onClick={async () => { if (!window.confirm("Mesaj silinsin?")) return; try { await moderate({ data: { action: "delete", id: m.id, channel: channel === "clan" ? "clan_chat_messages" : "chat_messages" } }); await cache.invalidateQueries({ queryKey: channel === "clan" ? ["clan-chat"] : ["chat"] }); } catch (e) { setError(e instanceof Error ? e.message : "Silinmədi"); } }}> [Sil]</Button><Link to="/admin-moderation" search={{ player: m.user_id }}> [Ban]</Link></>}</article>)}</div>
  </GameShell>;
}