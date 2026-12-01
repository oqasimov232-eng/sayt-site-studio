import { createFileRoute, Link } from "@tanstack/react-router";
import { GameShell } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { LIGHT_CASTLE } from "@/lib/castle-rules";

export const Route = createFileRoute("/_authenticated/castles_/light")({
  staticData: { sitemap: false },
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => gameHead(LIGHT_CASTLE, "CLAN.AZ The Castle of Light — 1-dən başlayaraq irəliləyən qala."),
  component: LightCastle,
});
function LightCastle() {
  const { user } = Route.useRouteContext();
  return <GameShell userId={user.id}><div className="castle-intro">
    <div>{LIGHT_CASTLE}</div><div><b>Qalanın adı:</b> {LIGHT_CASTLE}</div><div><b>Kordinat:</b> 1 və yuxarı</div>
    <Link to="/castles/light/explore" className="castle-entry">Qalaya Giriş</Link>
  </div></GameShell>;
}