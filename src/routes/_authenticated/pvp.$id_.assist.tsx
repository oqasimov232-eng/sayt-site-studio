import { createFileRoute } from "@tanstack/react-router";
import { PvpAssist } from "@/components/pvp-assist";
import { gameHead, profileQuery } from "@/lib/game-data";
import { pvpWatchQuery } from "@/lib/pvp-data";

export const Route = createFileRoute("/_authenticated/pvp/$id_/assist")({
  staticData: { sitemap: false },
  loader: async ({ context, params }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(pvpWatchQuery(params.id))]); },
  head: () => gameHead("Döyüşə kömək", "CLAN.AZ döyüşündə hücum edən və ya hücuma məruz qalan oyunçuya kömək seçimi."),
  component: Page,
});
function Page() { const { user } = Route.useRouteContext(); const { id } = Route.useParams(); return <PvpAssist userId={user.id} id={id} />; }
