import { createFileRoute } from "@tanstack/react-router";
import { GroupBattles } from "@/components/group-battles";
import { profileQuery, gameHead } from "@/lib/game-data";
import { groupsQuery } from "@/lib/group-battles-data";
export const Route = createFileRoute("/_authenticated/groups_/create")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(groupsQuery(context.user.id))]); },
  head: () => gameHead("Qrup Döyüşləri — Yeni qrup", "CLAN.AZ qrup döyüşləri: otaq yaradın, komanda toplayın və qızıl fondu uğrunda döyüşün."),
  component: Page,
});
function Page() { const { user } = Route.useRouteContext(); return <GroupBattles userId={user.id} mode="create" />; }
