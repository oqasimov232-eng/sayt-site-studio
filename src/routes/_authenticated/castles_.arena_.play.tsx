import { createFileRoute } from "@tanstack/react-router";
import { GameShell } from "@/components/game-shell";
import { RoyalArena } from "@/components/royal-arena";
import { gameHead, profileQuery } from "@/lib/game-data";

export const Route = createFileRoute("/_authenticated/castles_/arena_/play")({
  staticData: { sitemap: false },
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => gameHead("Royal Castle döyüşü", "CLAN.AZ Royal Castle — 1vs1 canlı qala arenası."),
  component: RoyalCastlePlay,
});
function RoyalCastlePlay() {
  const { user } = Route.useRouteContext();
  return <GameShell userId={user.id}><RoyalArena /></GameShell>;
}
