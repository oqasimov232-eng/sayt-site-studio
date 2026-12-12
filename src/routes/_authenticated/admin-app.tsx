import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { GameShell, GameRow } from "@/components/game-shell";
import { ListPager } from "@/components/list-pager";
import { Button } from "@/components/ui/button";
import { gameHead, profileQuery } from "@/lib/game-data";
import { isAdminQuery } from "@/lib/items-data";
import { readAndroidAppPlayers } from "@/lib/player-access.functions";

const appPlayersQuery = (userId: string, page: number) => queryOptions({
  queryKey: ["admin-app-players", userId, page],
  queryFn: () => readAndroidAppPlayers({ data: { page } }),
  staleTime: 30_000,
});

export const Route = createFileRoute("/_authenticated/admin-app")({
  staticData: { sitemap: false },
  loader: async ({ context }) => {
    const [, admin] = await Promise.all([
      context.queryClient.ensureQueryData(profileQuery(context.user.id)),
      context.queryClient.ensureQueryData(isAdminQuery(context.user.id)),
    ]);
    if (admin) await context.queryClient.ensureQueryData(appPlayersQuery(context.user.id, 0));
  },
  head: () => gameHead("Tətbiq istifadəçiləri", "CLAN.AZ Android tətbiqindən daxil olan oyunçuların administrator siyahısı."),
  component: AdminApp,
});

function AdminApp() {
  const { user } = Route.useRouteContext();
  const { data: admin } = useSuspenseQuery(isAdminQuery(user.id));
  return <GameShell userId={user.id}>
    <GameRow><strong>Tətbiq istifadəçiləri</strong></GameRow><div className="wap-divider" />
    {admin ? <AppPlayers userId={user.id} /> : <p className="game-inset">Bu bölmə yalnız administrator üçündür.</p>}
    <GameRow><Link to="/admin">Admin panel</Link></GameRow>
  </GameShell>;
}

function AppPlayers({ userId }: { userId: string }) {
  const [page, setPage] = useState(0);
  const read = useServerFn(readAndroidAppPlayers);
  const { data, refetch, isFetching } = useSuspenseQuery({ ...appPlayersQuery(userId, page), queryFn: () => read({ data: { page } }) });
  return <>
    <GameRow><strong>Son 30 gün: {data.total} oyunçu</strong></GameRow>
    <GameRow><Button variant="ghost" className="game-text-link" disabled={isFetching} onClick={() => { void refetch(); }}>Yenilə</Button></GameRow>
    {data.players.length === 0 && <p className="game-inset">Tətbiqdən giriş qeydə alınmayıb.</p>}
    {data.players.map(player => <GameRow key={player.id}>
      <Link to="/warrior" search={{ id: player.id }}>{player.login}</Link>
      <div>Son giriş: {new Intl.DateTimeFormat("az-AZ", { timeZone: "Asia/Baku", dateStyle: "short", timeStyle: "short" }).format(new Date(player.last_seen))}</div>
    </GameRow>)}
    <ListPager total={data.total} page={page} onPage={setPage} />
    <p className="game-inset">Siyahı tətbiqdən qeydə alınmış girişləri göstərir; faylı yükləyənlərin siyahısı deyil.</p>
  </>;
}