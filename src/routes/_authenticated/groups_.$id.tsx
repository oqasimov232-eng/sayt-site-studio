import { createFileRoute } from "@tanstack/react-router";
import { GroupBattles } from "@/components/group-battles";
import { profileQuery, gameHead } from "@/lib/game-data";
import { groupsQuery } from "@/lib/group-battles-data";
export const Route = createFileRoute("/_authenticated/groups_/$id")({
  staticData: { sitemap: false },
  loader: async ({ context, params }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(groupsQuery(context.user.id, params.id))]); },
  head: () => gameHead("Qrup Döyüşləri — Otaq", "CLAN.AZ qrup döyüşləri: otaq yaradın, komanda toplayın və qızıl fondu uğrunda döyüşün."),
  component: Page,
});
function Page() { const { user } = Route.useRouteContext(); const { id } = Route.useParams(); return <GroupBattles userId={user.id} mode="room" roomId={id} />; }
