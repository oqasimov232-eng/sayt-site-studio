import { createFileRoute, Link } from "@tanstack/react-router";
import { GameShell } from "@/components/game-shell";
import { RoyalArena } from "@/components/royal-arena";
import { gameHead, profileQuery } from "@/lib/game-data";
import { arenaLevelAllowed } from "@/lib/arena-access";

export const Route = createFileRoute("/_authenticated/castles_/arena_/play")({
  staticData: { sitemap: false },
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => gameHead("Royal Castle döyüşü", "CLAN.AZ Royal Castle — 1vs1 canlı qala arenası."),
  component: RoyalCastlePlay,
});
function RoyalCastlePlay() {
  const { user } = Route.useRouteContext();
  const profile = Route.useLoaderData();
  return <GameShell userId={user.id}>{arenaLevelAllowed(profile.level) ? <RoyalArena /> : <div className="castle-intro"><div className="arena-notice">Royal Castle yalnız 4-cü səviyyə və yuxarı oyunçular üçündür.</div><Link to="/castles" className="arena-back">Qalalara qayıt</Link></div>}</GameShell>;
}
