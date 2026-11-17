import { createFileRoute } from "@tanstack/react-router";
import { VipCastle } from "@/components/vip-castle";
import { gameHead, profileQuery } from "@/lib/game-data";
import { vipCastleQuery } from "@/lib/vip-castle-data";
export const Route = createFileRoute("/_authenticated/castles_/vip_/explore")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(vipCastleQuery(context.user.id))]); },
  head: () => gameHead("Vip Castle döyüş sxemi", "CLAN.AZ Vip Castle avtomatik döyüş sxemi: 500 mob, 450 qələbə, 16000 təcrübə, 5000 qızıl və 10–15 əşya."),
  component: Page,
});
function Page() { const { user } = Route.useRouteContext(); return <VipCastle userId={user.id} scheme />; }