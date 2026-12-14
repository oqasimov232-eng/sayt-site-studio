import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameShell, GameRow } from "@/components/game-shell";
import { LabyrinthView } from "@/components/labyrinth-view";
import { gameHead, profileQuery } from "@/lib/game-data";
import { equippedItemsQuery, isAdminQuery } from "@/lib/items-data";

export const Route = createFileRoute("/_authenticated/admin-labyrinth")({
  staticData: { sitemap: false },
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(profileQuery(context.user.id)),
      context.queryClient.ensureQueryData(isAdminQuery(context.user.id)),
      context.queryClient.ensureQueryData(equippedItemsQuery(context.user.id)),
    ]);
  },
  head: () => gameHead("Meşə Labirinti", "Yeni qalanın administrator üçün nümunə görünüşü."),
  component: AdminLabyrinth,
});

function AdminLabyrinth() {
  const { user } = Route.useRouteContext();
  const { data: admin } = useSuspenseQuery(isAdminQuery(user.id));
  const { data: worn } = useSuspenseQuery(equippedItemsQuery(user.id));
  return <GameShell userId={user.id}>
    <GameRow><strong>Meşə Labirinti (nümunə)</strong></GameRow><div className="wap-divider" />
    {admin ? <LabyrinthView layers={worn.map(o => ({ key: o.id, ...o.item }))} /> : <p className="game-inset">Bu bölmə yalnız administrator üçündür.</p>}
    <GameRow><Link to="/admin">Admin panel</Link></GameRow>
  </GameShell>;
}
