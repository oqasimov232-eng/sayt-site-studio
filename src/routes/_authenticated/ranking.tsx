import { createFileRoute, Link } from "@tanstack/react-router";
import { GameShell, GameRow } from "@/components/game-shell";
import { Button } from "@/components/ui/button";
import { WapTitle } from "@/components/wap";
import { gameHead, profileQuery } from "@/lib/game-data";
import { rankingKinds, rankings } from "@/lib/ranking-rules";

export const Route = createFileRoute("/_authenticated/ranking")({
  staticData: { sitemap: false },
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => gameHead("Oyunda Liderler", "CLAN.AZ real qələbə, rang, qızıl, Brilliant, mob və aktiv vaxt reytinqləri."),
  component: Ranking,
});

function Ranking() {
  const { user } = Route.useRouteContext();
  return <GameShell userId={user.id}>
    <section className="ranking-content">
      <div className="ranking-heading"><WapTitle>Oyunda Liderler</WapTitle></div>
      <div className="wap-divider" />
      <nav aria-label="Top Reyting" className="ranking-menu">
        {rankingKinds.map(kind => <GameRow key={kind}><Link to="/ranking/$kind" params={{ kind }}>{rankings[kind].label}</Link></GameRow>)}
      </nav>
      <div className="wap-divider" />
      <div className="ranking-back"><Button asChild variant="wap"><Link to="/game">Geri</Link></Button></div>
    </section>
  </GameShell>;
}