import { createFileRoute } from "@tanstack/react-router";
import { VipCastle } from "@/components/vip-castle";
import { gameHead, profileQuery } from "@/lib/game-data";
import { vipCastleQuery } from "@/lib/vip-castle-data";
export const Route = createFileRoute("/_authenticated/castles_/vip")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(vipCastleQuery(context.user.id))]); },
  head: () => gameHead("Vip Castle", "CLAN.AZ Vip Castle: VIP oyunçular üçün 24 saatda bir dəfə on saatlıq avtomatik döyüş və mükafatlar."),
  component: Page,
});
function Page() { const { user } = Route.useRouteContext(); return <VipCastle userId={user.id} />; }