import { createFileRoute } from "@tanstack/react-router";
import { DragonCastle } from "@/components/dragon-castle";
import { profileQuery,gameHead } from "@/lib/game-data";
import { dragonQuery } from "@/lib/dragon-data";
export const Route = createFileRoute("/_authenticated/castles_/dragon_/create")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)),context.queryClient.ensureQueryData(dragonQuery(context.user.id))]); },
  head: () => gameHead("Əjdaha — Yeni qrup", "CLAN.AZ Əjdaha Qalasında on nəfərlik yeni döyüş qrupu yaradın."),
  component: Page,
});
function Page() { const { user }=Route.useRouteContext(); return <DragonCastle userId={user.id} mode="create" />; }