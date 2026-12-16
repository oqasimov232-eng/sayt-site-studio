import { PlayerName } from "@/components/player-name";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { GameShell, GameRow } from "@/components/game-shell";
import { onlineQuery, profileQuery, gameHead } from "@/lib/game-data";
import { gameAssets } from "@/lib/game-assets";
import sendIcon from "@/assets/send.png.asset.json";
import { useEffect, useState } from "react";
import { ListPager, PAGE_SIZE, pageSlice } from "@/components/list-pager";
import { orderOnlinePlayers } from "@/lib/online-players";
import { subscribeOnlinePresence } from "@/lib/online-presence";
import { requestOnlinePresenceRefresh } from "@/lib/player-activity";

export const Route = createFileRoute("/_authenticated/online")({
  staticData: { sitemap: false }, loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(onlineQuery)]); }, head: () => gameHead("Online döyüşçülər", "CLAN.AZ-da hal-hazırda aktiv oyunçular."), component: Online });
function Online() {
  const { user } = Route.useRouteContext();
  const { data: players } = useSuspenseQuery(onlineQuery); const cache = useQueryClient();
  const [page, setPage] = useState(0);
  useEffect(() => {
    const stop = subscribeOnlinePresence(cache);
    requestOnlinePresenceRefresh();
    return stop;
  }, [cache]);
  const visiblePlayers = orderOnlinePlayers(players.filter(row => row.profiles));
  const currentPage = Math.min(page, Math.max(0, Math.ceil(visiblePlayers.length / PAGE_SIZE) - 1));
   return <GameShell userId={user.id}><div className="wap-divider h-[9px]!" /><GameRow icon={gameAssets.online}><a href="/online" onClick={e => { e.preventDefault(); setPage(0); void cache.invalidateQueries({ queryKey: ["online"] }); void cache.invalidateQueries({ queryKey: ["vip-players"] }); }}>Hal-hazırda Online ({players.length})</a></GameRow><div className="wap-divider h-[9px]!" />{pageSlice(visiblePlayers, currentPage).map(row => row.profiles && <div className="game-online-player" key={row.user_id}><Link className={row.profiles.side === "vampir" ? "game-vampire-name" : "game-player-name"} to="/warrior" search={{ id: row.user_id }}><PlayerName player={row.profiles} /></Link>{row.user_id !== user.id && <Link to="/mail/$id" params={{ id: row.user_id }} aria-label={`${row.profiles.login} üçün mektub`} className="mail-icon-link"><img src={sendIcon.url} alt="" width={20} height={17} /></Link>}</div>)}<ListPager total={visiblePlayers.length} page={currentPage} onPage={setPage} />{visiblePlayers.length >= 5 ? <div className="wap-divider h-[9px]!" /> : <hr className="game-online-rule" />}</GameShell>;
}