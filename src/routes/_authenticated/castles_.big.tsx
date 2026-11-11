import { createFileRoute, Link } from "@tanstack/react-router";
import { GameShell } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";

export const Route = createFileRoute("/_authenticated/castles_/big")({
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => gameHead("Big Castle", "CLAN.AZ Big Castle — X/Y xəritəsi, maneələr, sandıq və açarlar."),
  component: BigCastle,
});
function BigCastle() {
  const { user } = Route.useRouteContext();
  return <GameShell userId={user.id}><div className="castle-intro">
    <div>Big Castle</div><div><b>Qalanın adı:</b> Big Castle</div><div><b>Kordinat:</b> X:1-10, Y:1-12</div><div><b>Aktivlik:</b> Bütün gün</div>
    <Link to="/castles/big/explore" className="castle-entry">Qalaya Giriş</Link>
  </div></GameShell>;
}
