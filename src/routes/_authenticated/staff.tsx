import { createFileRoute, Link } from "@tanstack/react-router";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { gameAssets as a } from "@/lib/game-assets";

export const Route = createFileRoute("/_authenticated/staff")({
  staticData: { sitemap: false },
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => gameHead("İdarə heyəti", "Oyunun idarə heyəti."), component: Staff,
});

function Staff() {
  const { user } = Route.useRouteContext();
  return <GameShell userId={user.id}>
    <div className="wap-title">İdare heyeti</div>
    <p className="game-inset">Oyunla bağlı sual və təkliflər üçün <b>Admin</b> nikinə yazın.</p>
    <GameRow icon={a.rules}><Link to="/contact">Adminle elaqe</Link></GameRow>
  </GameShell>;
}
