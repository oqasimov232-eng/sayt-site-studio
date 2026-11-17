import { createFileRoute } from "@tanstack/react-router";
import { ZombieCastle } from "@/components/zombie-castle";
import { profileQuery, gameHead } from "@/lib/game-data";
import { zombieQuery } from "@/lib/zombie-data";
export const Route = createFileRoute("/_authenticated/castles_/zombie_/room_/$id_/invite")({
  staticData: { sitemap: false },
 loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(zombieQuery(context.user.id))]); },
 head: () => gameHead("Zombie Castle — Döyüşçü çağır", "CLAN.AZ Zombie Castle qrupları, döyüşçülər, zombi döyüşləri və xal mükafatları."),
 component: Page,
});
function Page() { const { user } = Route.useRouteContext(); const { id } = Route.useParams(); return <ZombieCastle userId={user.id} mode="invite" roomId={id} />; }
