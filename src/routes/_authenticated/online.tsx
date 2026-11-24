import { PlayerName } from "@/components/player-name";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { GameShell, GameRow } from "@/components/game-shell";
import { onlineQuery, profileQuery, gameHead } from "@/lib/game-data";
import { gameAssets } from "@/lib/game-assets";
import sendIcon from "@/assets/send.png.asset.json";

export const Route = createFileRoute("/_authenticated/online")({
  staticData: { sitemap: false }, loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(onlineQuery)]); }, head: () => gameHead("Online döyüşçülər", "CLAN.AZ-da hal-hazırda aktiv oyunçular."), component: Online });
function Online() {
  const { user } = Route.useRouteContext();
  const { data: players } = useSuspenseQuery(onlineQuery); const cache = useQueryClient();
   return <GameShell userId={user.id}><GameRow icon={gameAssets.online}><a href="/online" onClick={e => { e.preventDefault(); void cache.invalidateQueries({ queryKey: ["online"] }); void cache.invalidateQueries({ queryKey: ["vip-players"] }); }}>Hal-hazırda Online ({players.length})</a></GameRow>{players.map(row => row.profiles && <div className="game-online-player" key={row.user_id}><Link className={row.profiles.side === "vampir" ? "game-vampire-name" : "game-player-name"} to="/warrior" search={{ id: row.user_id }}><PlayerName player={row.profiles} /></Link>{row.user_id !== user.id && <Link to="/mail/$id" params={{ id: row.user_id }} aria-label={`${row.profiles.login} üçün mektub`} className="mail-icon-link"><img src={sendIcon.url} alt="" width={20} height={17} /></Link>}</div>)}<hr className="game-online-rule" /></GameShell>;
}