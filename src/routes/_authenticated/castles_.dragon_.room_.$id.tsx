import { createFileRoute } from "@tanstack/react-router";
import { DragonCastle } from "@/components/dragon-castle";
import { profileQuery,gameHead } from "@/lib/game-data";
import { dragonQuery } from "@/lib/dragon-data";
export const Route = createFileRoute("/_authenticated/castles_/dragon_/room_/$id")({
  staticData: { sitemap: false },
  loader: async ({ context,params }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)),context.queryClient.ensureQueryData(dragonQuery(context.user.id,params.id))]); },
  head: () => gameHead("Əjdaha — Döyüş otağı", "CLAN.AZ Əjdahaya ox atın, düzgün mövqe seçin və qrupunuzla döyüşün."),
  component: Page,
});
function Page() { const { user }=Route.useRouteContext(); const { id }=Route.useParams(); return <DragonCastle userId={user.id} mode="room" groupId={id} />; }