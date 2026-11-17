import { createFileRoute, Link } from "@tanstack/react-router";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";

export const Route = createFileRoute("/_authenticated/help")({
  staticData: { sitemap: false },
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => gameHead("Məlumat və qaydalar", "CLAN.AZ ümumi oyun məlumatı və adminlə əlaqə."),
  component: Help,
});

function Help() {
  const { user } = Route.useRouteContext();
  return <GameShell userId={user.id}><div className="game-help-menu">
    <GameRow><Link to="/information">Ümumi Melumat</Link></GameRow>
    <GameRow><Link to="/contact">Adminle elaqe</Link></GameRow>
  </div></GameShell>;
}