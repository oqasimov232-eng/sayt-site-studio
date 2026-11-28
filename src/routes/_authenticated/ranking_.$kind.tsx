import { PlayerName } from "@/components/player-name";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameShell, GameRow } from "@/components/game-shell";
import { Button } from "@/components/ui/button";
import { WapTitle } from "@/components/wap";
import { gameHead, profileQuery } from "@/lib/game-data";
import { gameAssets } from "@/lib/game-assets";
import { leaderboardQuery } from "@/lib/ranking-data";
import top1 from "@/assets/top-place-1.gif.asset.json";
import top2 from "@/assets/top-place-2.gif.asset.json";
import top3 from "@/assets/top-place-3.gif.asset.json";
const topIcons = [top1.url, top2.url, top3.url];
import { rankingKinds, rankings, rankingValue } from "@/lib/ranking-rules";

export const Route = createFileRoute("/_authenticated/ranking_/$kind")({
  staticData: { sitemap: false },
  loader: async ({ context, params }) => {
    const kind = rankingKinds.find(k => k === params.kind);
    if (!kind) throw notFound();
    await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(leaderboardQuery(context.user.id, kind))]);
    return { kind };
  },
  head: ({ loaderData }) => gameHead(loaderData ? rankings[loaderData.kind].title : "Reytinq", "CLAN.AZ oyunçularının real göstəricilərə görə liderlik siyahısı."),
  component: Leaderboard,
});

function Leaderboard() {
  const { user } = Route.useRouteContext();
  const { kind } = Route.useLoaderData();
  const { data: rows } = useSuspenseQuery(leaderboardQuery(user.id, kind));
  return <GameShell userId={user.id}>
    <section className="ranking-content">
      <div className="ranking-heading"><WapTitle>{rankings[kind].title}</WapTitle></div>
      <div className="wap-divider" />
      {kind === "active" && <div className="ranking-active-heading"><WapTitle>Top 20</WapTitle></div>}
      <div className={`ranking-list${kind === "active" ? " ranking-active-list" : ""}`}>
        {rows.map((p, index) => <div key={p.id} className="ranking-player">
          {(kind === "active" || kind === "mobs") && index < 3 ? <img src={topIcons[index]} alt={`${index + 1}`} width={31} height={26} className="ranking-top-icon" /> : null}<span>{index + 1}) </span>
          <Link to="/warrior" search={{ id: p.id }} className={p.side === "vampir" ? "game-vampire-name" : "game-player-name"}><PlayerName player={p} /></Link>
          {kind !== "wins" && <span> ({rankingValue(kind, p.value)})</span>}
        </div>)}
        {rows.length === 0 && <p className="ranking-empty">Hələ nəticə yoxdur</p>}
      </div>
      <div className="wap-divider" />
      <div className="ranking-back"><Button asChild variant="wap"><Link to="/ranking">Geri</Link></Button></div>
      <GameRow icon={gameAssets.ranking}><Link to="/ranking">Top Reyting</Link></GameRow>
    </section>
  </GameShell>;
}