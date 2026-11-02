import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameShell, GameRow } from "@/components/game-shell";
import { onlineQuery, profileQuery, gameHead } from "@/lib/game-data";
import { gameAssets } from "@/lib/game-assets";

export const Route = createFileRoute("/_authenticated/online")({ loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(onlineQuery)]); }, head: () => gameHead("Online döyüşçülər", "KLAN.AZ-da hal-hazırda aktiv oyunçular."), component: Online });
function Online() {
  const { user } = Route.useRouteContext();
  const { data: players } = useSuspenseQuery(onlineQuery);
   return <GameShell userId={user.id}><GameRow icon={gameAssets.online}>Hal-hazırda Online ({players.length})</GameRow>{players.map(row => row.profiles && <div className="game-online-player" key={row.user_id}><Link className={row.profiles.side === "vampir" ? "game-vampire-name" : "game-player-name"} to="/warrior" search={{ id: row.user_id }}>{row.profiles.login} [{row.profiles.level}]</Link></div>)}<hr className="game-online-rule" /></GameShell>;
}