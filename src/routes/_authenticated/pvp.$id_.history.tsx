import { createFileRoute } from "@tanstack/react-router";
import { PvpRoom } from "@/components/pvp-room";
import { profileQuery, gameHead } from "@/lib/game-data";
import { pvpQuery, pvpChatQuery } from "@/lib/pvp-data";
import { smileysQuery } from "@/lib/smileys-data";
export const Route = createFileRoute("/_authenticated/pvp/$id_/history")({
  staticData: { sitemap: false },
  loader: async ({context,params}) => {await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)),context.queryClient.ensureQueryData(pvpQuery(context.user.id,params.id)),context.queryClient.ensureQueryData(pvpChatQuery(params.id))]); void context.queryClient.prefetchQuery(smileysQuery);},
  head: () => gameHead("Oyunun gedişatı","CLAN.AZ oyunçulararası döyüş — oyunun gedişatı."), component: Page,
});
function Page() {const {user}=Route.useRouteContext();const {id}=Route.useParams();return <PvpRoom userId={user.id} id={id} view="history"/>;}
