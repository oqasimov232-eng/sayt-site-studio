import { createFileRoute } from "@tanstack/react-router";
import { PvpSpectator } from "@/components/pvp-spectator";
import { gameHead, profileQuery } from "@/lib/game-data";
import { pvpWatchQuery } from "@/lib/pvp-data";

export const Route = createFileRoute("/_authenticated/pvp/$id_/watch")({
  staticData: { sitemap: false },
  loader: async ({ context, params }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(pvpWatchQuery(params.id))]); },
  head: () => gameHead("Döyüşü izlə", "CLAN.AZ oyunçulararası döyüşün raundları və zərbə gedişatı."),
  component: Page,
});
function Page() { const { user } = Route.useRouteContext(); const { id } = Route.useParams(); return <PvpSpectator userId={user.id} id={id} />; }
