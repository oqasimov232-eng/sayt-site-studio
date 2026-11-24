import { messageColorClass } from "@/lib/vip-rules";
import { PlayerName } from "@/components/player-name";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameShell } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { dialogs, mailQuery, mailStamp } from "@/lib/mail-data";
import { SmileyText } from "@/components/smiley-text";
import { smileysQuery } from "@/lib/smileys-data";

export const Route = createFileRoute("/_authenticated/mail")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(mailQuery(context.user.id))]); void context.queryClient.prefetchQuery(smileysQuery); },
  head: () => gameHead("Size gelen mektublar", "Oyunçular arası şəxsi məktublar."), component: Inbox,
});

function Inbox() {
  const { user } = Route.useRouteContext();
  const { data } = useSuspenseQuery(mailQuery(user.id));
  const list = dialogs(data, user.id);
  return <GameShell userId={user.id}>
    <div className="mail-head"><div className="wap-title">Size gelen mektublar</div></div>
    {list.length === 0 && <p className="mail-empty">Mesaj yoxdur.</p>}
    {list.map(d => <Link key={d.other.id} to="/mail/$id" params={{ id: d.other.id }} className="mail-dialog">
      <PlayerName player={d.other} /> <span className="mail-stamp">{mailStamp(d.last.created_at)}</span><br />
      {d.last.sender_id === user.id && <span className="mail-mine" aria-label="Men yazdim">↩</span>}<b className={messageColorClass(d.last.message_color)}><SmileyText text={d.last.body.length > 40 ? `${d.last.body.slice(0, 40)} ...` : d.last.body} /></b>{d.unread > 0 && <span className="mail-unread"> (+{d.unread})</span>}
    </Link>)}
  </GameShell>;
}
