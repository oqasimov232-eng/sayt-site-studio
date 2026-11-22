import { PlayerName } from "@/components/player-name";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { GameShell } from "@/components/game-shell";
import { Button } from "@/components/ui/button";
import { profileQuery, gameHead } from "@/lib/game-data";
import { communityQuery } from "@/lib/community-data";
import { allMobsQuery } from "@/lib/mobs-data";
import { CommunityError, CommunityMissing } from "@/components/community-ui";
export const Route = createFileRoute("/_authenticated/search")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { q?: string } => ({ q: typeof s["q"] === "string" ? s["q"] : "" }),
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(communityQuery(context.user.id)), context.queryClient.ensureQueryData(allMobsQuery)]); },
  head: () => gameHead("Axtarış Sistemi", "CLAN.AZ döyüşçülərini ləqəb və ya ID ilə axtarın."), errorComponent: CommunityError, notFoundComponent: CommunityMissing, component: Search,
});
function Search() {
  const { user } = Route.useRouteContext(); const { q = "" } = Route.useSearch(); const navigate = Route.useNavigate();
  const [text, setText] = useState(q); const { data } = useSuspenseQuery(communityQuery(user.id)); const { data: mobs } = useSuspenseQuery(allMobsQuery);
  const needle = q.toLocaleLowerCase().trim(); const foundMobs = needle ? mobs.filter(m => m.name.toLocaleLowerCase().includes(needle)) : [];
  const found = data.players.filter(p => p.login.toLocaleLowerCase().includes(q.toLocaleLowerCase().trim()) || String(p.player_number) === q.trim());
  const mobResult = q && foundMobs.length > 0;
  return <GameShell userId={user.id}>{!mobResult && <form className="game-search-form" onSubmit={e => { e.preventDefault(); void navigate({ search: { q: text.trim() } }); }}><label htmlFor="player-search">Leqeb, id ve ya mob adı:</label><input id="player-search" value={text} onChange={e => setText(e.target.value)} required maxLength={40} /><Button variant="wap" type="submit">Axtar</Button></form>}{q && <div className="community-results">{mobResult && <><div className="wap-title">Axtardığınız istifadəçi tapıldı</div><div className="search-mob-results">{foundMobs.map(m => <div className="search-mob-result" key={m.id}>Leqeb: <Link to="/mob/$id" params={{ id: m.id }} search={{ any: 1 }}>{m.name} [{m.level}]</Link></div>)}</div></>}{found.length === 0 ? (mobResult ? <><div className="wap-divider" /><div className="wap-title search-mob-missing">⚠ Yazdığınız ləqəbə oxşar heç bir nəticə tapılmadı</div></> : <p>Döyüşçü tapılmadı</p>) : found.map(p => <div className="game-row" key={p.id}><Link to="/warrior" search={{ id: p.id }} className={p.side === "vampir" ? "game-vampire-name" : "game-player-name"}><PlayerName player={p} /></Link><span>ID: {p.player_number}</span></div>)}{mobResult && <div className="search-mob-back"><Button variant="wap" onClick={() => { setText(q); void navigate({ search: { q: "" } }); }}>Geri</Button></div>}</div>}</GameShell>;
}