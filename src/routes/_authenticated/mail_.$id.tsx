import { useServerFn } from "@tanstack/react-start";
import { communityAction } from "@/lib/community.functions";
import { MessageColorSelect } from "@/components/message-color-select";
import { isVip, messageColorClass, type MessageColor } from "@/lib/vip-rules";
import { PlayerName } from "@/components/player-name";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { GameShell } from "@/components/game-shell";
import { Button } from "@/components/ui/button";
import { gameHead, profileQuery } from "@/lib/game-data";
import { mailQuery, presenceQuery } from "@/lib/mail-data";
import { supabase } from "@/integrations/supabase/client";
import sendIcon from "@/assets/send.png.asset.json";
import { SmileyText } from "@/components/smiley-text";
import { splitItemCodes } from "@/lib/chat-item-rules";
function MailItemText({ text, messageId }: { text: string; messageId: string }) {
  return <>{splitItemCodes(text).map((p, i) => p.no ? <Link key={i} to="/item/$id" params={{ id: "ref" }} search={{ msg: messageId, no: Number(p.no) }} className="game-text-link">{p.text}</Link> : <SmileyText key={i} text={p.text} />)}</>;
}
import { smileysQuery } from "@/lib/smileys-data";

export const Route = createFileRoute("/_authenticated/mail_/$id")({
  staticData: { sitemap: false },
  loader: async ({ context, params }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(profileQuery(params.id)), context.queryClient.ensureQueryData(mailQuery(context.user.id))]); void context.queryClient.prefetchQuery(smileysQuery); },
  head: () => gameHead("Mektub", "Oyunçu ilə şəxsi yazışma."), component: Dialog,
});

function Dialog() {
  const { user } = Route.useRouteContext(); const { id } = Route.useParams(); const cache = useQueryClient();
  const action = useServerFn(communityAction);
  const { data: me } = useSuspenseQuery(profileQuery(user.id));
  const [color, setColor] = useState<MessageColor>("normal");
  const { data: other } = useSuspenseQuery(profileQuery(id));
  const { data: all } = useSuspenseQuery(mailQuery(user.id));
  const { data: online } = useQuery(presenceQuery(id));
  const rows = all.filter(m => (m.sender_id === id && m.recipient_id === user.id) || (m.sender_id === user.id && m.recipient_id === id));
  const unread = rows.some(m => m.recipient_id === user.id && !m.is_read);
  const { data: block } = useQuery({ queryKey: ["mail-block", id], queryFn: async () => (await supabase.rpc("mail_block_reason", { _recipient: id })).data ?? null });
  const [body, setBody] = useState(""); const [busy, setBusy] = useState(false); const [note, setNote] = useState(""); const [error, setError] = useState("");
  useEffect(() => { setBody(sessionStorage.getItem(`mail-draft:${user.id}:${id}`) ?? ""); }, [user.id, id]);
  useEffect(() => { if (unread) void supabase.rpc("mark_mail_read", { _from: id }).then(() => cache.invalidateQueries({ queryKey: ["mail", user.id] })); }, [unread, id, user.id, cache]);
  const [reloading, setReloading] = useState(false);
  const refresh = async (e: React.MouseEvent) => { e.preventDefault(); if (reloading) return; setReloading(true); setNote(""); setError(""); await Promise.all([cache.refetchQueries({ queryKey: ["mail", user.id] }), cache.refetchQueries({ queryKey: ["presence", id] }), cache.refetchQueries({ queryKey: ["mail-block"] }), cache.refetchQueries({ queryKey: ["profile"] })]); setReloading(false); };
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); const text = body.trim(); if (!text || busy) return;
    if (id === user.id) { setError("Özünüzə məktub yaza bilməzsiniz"); return; }
    setBusy(true); setError(""); setNote("");
    try { await action({ data: { action: "mail", id, body: text.slice(0, 2000), color: isVip(me.vip_until) ? color : "normal" } }); }
    catch (err) { setError(err instanceof Error ? err.message : "Məktub göndərilmədi"); setBusy(false); return; }
    setBusy(false);
    setBody(""); sessionStorage.removeItem(`mail-draft:${user.id}:${id}`); setNote(`Sizin mektub ${other.login}, üçün gonderildi...`); await cache.invalidateQueries({ queryKey: ["mail", user.id] });
  };
  return <GameShell userId={user.id}>
    <div className="mail-chat">
      <div className="mail-to"><img src={sendIcon.url} alt="" width={20} height={17} /> <Link to="/warrior" search={{ id }} className={other.side === "vampir" ? "game-vampire-name" : "game-player-name"}><PlayerName player={other} /></Link> ({online ? "Online" : "Offline"})</div>
      {block === "friends" ? <p className="mail-friends-only">{other.login} . Dostlardan məktub qəbul edir.</p> : block === "ignore" ? <p className="wap-error">Bu döyüşçü sizi iqnor edib.</p> : <form onSubmit={send}>
        <textarea aria-label="Mektub" className="mail-text" value={body} maxLength={2000} onChange={e => setBody(e.target.value)} />
        <MessageColorSelect until={me.vip_until} value={color} onChange={setColor} />
        <div className="mail-send"><Link to="/smileys" search={{ mail: id }} className="mail-smiley-link" aria-label="Smaylikler" onClick={() => sessionStorage.setItem(`mail-draft:${user.id}:${id}`, body)}>🙂</Link><Button variant="wap" type="submit" disabled={busy}>Gönder</Button></div>
      </form>}
      <a href="#" role="button" className="mail-refresh" aria-busy={reloading} style={{ opacity: reloading ? 0.5 : 1 }} onClick={refresh}>🔄 Sehifeni Yenile</a>
      {note && <div className="mail-note" role="status">✔{note}</div>}
      {error && <p className="wap-error" role="alert">{error}</p>}
    </div>
    <div className="mail-list">
      {rows.length === 0 && <p>Mesaj yoxdur.</p>}
      {rows.map(m => <div key={m.id} className={m.sender_id === user.id ? "mail-bubble mail-bubble-mine" : "mail-bubble"}>
        <div className={messageColorClass(m.message_color)}><MailItemText text={m.body} messageId={m.id} /> <time className="mail-message-time" dateTime={m.created_at}>{new Intl.DateTimeFormat("az-AZ", { timeZone: "Asia/Baku", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(m.created_at))}</time></div>
        {m.sender_id === user.id && <small className="mail-check">{m.is_read ? "✔✔" : "✔"}</small>}
      </div>)}
    </div>
  </GameShell>;
}
