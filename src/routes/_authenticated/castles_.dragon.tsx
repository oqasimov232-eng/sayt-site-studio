import { createFileRoute } from "@tanstack/react-router";
import { DragonCastle } from "@/components/dragon-castle";
import { profileQuery,gameHead } from "@/lib/game-data";
import { dragonQuery } from "@/lib/dragon-data";
export const Route = createFileRoute("/_authenticated/castles_/dragon")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)),context.queryClient.ensureQueryData(dragonQuery(context.user.id))]); },
  head: () => gameHead("Dragon Castle", "CLAN.AZ Əjdaha Qalası: qruplar, taktiki ox döyüşü və hədiyyə qutuları."),
  component: Page,
});
function Page() { const { user }=Route.useRouteContext(); return <DragonCastle userId={user.id} mode="entry" />; }