import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { GameShell, GameRow } from "@/components/game-shell";
import { ListPager } from "@/components/list-pager";
import { Button } from "@/components/ui/button";
import { gameHead, profileQuery } from "@/lib/game-data";
import { isAdminQuery } from "@/lib/items-data";
import { readLabyrinthLog } from "@/lib/labyrinth.functions";

const logQuery = (userId: string, page: number) => queryOptions({
  queryKey: ["admin-labyrinth-log", userId, page],
  queryFn: () => readLabyrinthLog({ data: { page } }),
  staleTime: 15_000,
});

export const Route = createFileRoute("/_authenticated/admin-labyrinth")({
  staticData: { sitemap: false },
  loader: async ({ context }) => {
    const [, admin] = await Promise.all([
      context.queryClient.ensureQueryData(profileQuery(context.user.id)),
      context.queryClient.ensureQueryData(isAdminQuery(context.user.id)),
    ]);
    if (admin) await context.queryClient.ensureQueryData(logQuery(context.user.id, 0));
  },
  head: () => gameHead("Labirint qazancları", "Labirintdə qazanılan mükafatların administrator jurnalı."),
  component: AdminLabyrinth,
});

function AdminLabyrinth() {
  const { user } = Route.useRouteContext();
  const { data: admin } = useSuspenseQuery(isAdminQuery(user.id));
  return <GameShell userId={user.id}>
    <GameRow><strong>Labirint qazancları</strong></GameRow><div className="wap-divider" />
    {admin ? <Prizes userId={user.id} /> : <p className="game-inset">Bu bölmə yalnız administrator üçündür.</p>}
    <GameRow><Link to="/labyrinth">Labirint</Link></GameRow>
    <GameRow><Link to="/admin">Admin panel</Link></GameRow>
  </GameShell>;
}

const when = new Intl.DateTimeFormat("az-AZ", { timeZone: "Asia/Baku", dateStyle: "short", timeStyle: "medium", hourCycle: "h23" });

function Prizes({ userId }: { userId: string }) {
  const [page, setPage] = useState(0);
  const read = useServerFn(readLabyrinthLog);
  const { data, refetch, isFetching } = useSuspenseQuery({ ...logQuery(userId, page), queryFn: () => read({ data: { page } }) });
  return <>
    <GameRow><strong>Cəmi qazanc: {data.total}</strong></GameRow>
    <GameRow><Button variant="ghost" className="game-text-link" disabled={isFetching} onClick={() => { void refetch(); }}>Yenilə</Button></GameRow>
    {data.rows.length === 0 && <p className="game-inset">Labirintdə hələ heç nə qazanılmayıb.</p>}
    {data.rows.map(row => <GameRow key={row.id}>
      <Link to="/warrior" search={{ id: row.user_id }}>{row.login}</Link> — {row.kind === "exit" ? "çıxış mükafatı" : "sandıq"}: <b>{row.body}</b>
      <div>{when.format(new Date(row.created_at))}</div>
    </GameRow>)}
    <ListPager total={data.total} page={page} onPage={setPage} />
  </>;
}
