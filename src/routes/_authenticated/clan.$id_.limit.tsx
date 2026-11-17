import { createFileRoute } from "@tanstack/react-router";
import { ClanSettings } from "@/components/clan-settings";
import { profileQuery, gameHead } from "@/lib/game-data";
import { clanQuery, clanMembersQuery, clanEmblemsQuery } from "@/lib/clans-data";
export const Route = createFileRoute("/_authenticated/clan/$id_/limit")({
  staticData: { sitemap: false }, loader: async ({ context, params }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(clanQuery(params.id)), context.queryClient.ensureQueryData(clanMembersQuery(params.id)), context.queryClient.ensureQueryData(clanEmblemsQuery)]); }, head: () => gameHead("Klan qızıl limiti", "Klan döyüşləri üçün qızıl limiti seçimi."), component: Page });
function Page() { const { user } = Route.useRouteContext(); const { id } = Route.useParams(); return <ClanSettings id={id} userId={user.id} mode="limit" />; }
