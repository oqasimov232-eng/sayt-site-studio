import { PlayerName } from "@/components/player-name";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { GameShell } from "@/components/game-shell";
import { Button } from "@/components/ui/button";
import { profileQuery, gameHead } from "@/lib/game-data";
import { communityQuery } from "@/lib/community-data";
import { CommunityError, CommunityMissing } from "@/components/community-ui";
export const Route = createFileRoute("/_authenticated/search")({
  validateSearch: (s: Record<string, unknown>): { q?: string } => ({ q: typeof s["q"] === "string" ? s["q"] : "" }),
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(communityQuery(context.user.id))]); },
  head: () => gameHead("Axtarış Sistemi", "CLAN.AZ döyüşçülərini ləqəb və ya ID ilə axtarın."), errorComponent: CommunityError, notFoundComponent: CommunityMissing, component: Search,
});
function Search() {
  const { user } = Route.useRouteContext(); const { q = "" } = Route.useSearch(); const navigate = Route.useNavigate();
  const [text, setText] = useState(q); const { data } = useSuspenseQuery(communityQuery(user.id));
  const found = data.players.filter(p => p.login.toLocaleLowerCase().includes(q.toLocaleLowerCase().trim()) || String(p.player_number) === q.trim());
  return <GameShell userId={user.id}><form className="game-search-form" onSubmit={e => { e.preventDefault(); void navigate({ search: { q: text.trim() } }); }}><label htmlFor="player-search">Leqeb ve ya id:</label><input id="player-search" value={text} onChange={e => setText(e.target.value)} required maxLength={40} /><Button variant="wap" type="submit">Axtar</Button></form>{q && <div className="community-results">{found.length === 0 ? <p>Döyüşçü tapılmadı</p> : found.map(p => <div className="game-row" key={p.id}><Link to="/warrior" search={{ id: p.id }} className={p.side === "vampir" ? "game-vampire-name" : "game-player-name"}><PlayerName player={p} /></Link><span>ID: {p.player_number}</span></div>)}</div>}</GameShell>;
}