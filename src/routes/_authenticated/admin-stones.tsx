import { createFileRoute } from "@tanstack/react-router";
import { AdminConsumables } from "@/components/admin-consumables";
import { gameHead, profileQuery } from "@/lib/game-data";
import { isAdminQuery } from "@/lib/items-data";
export const Route = createFileRoute("/_authenticated/admin-stones")({
  staticData: { sitemap: false }, loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(isAdminQuery(context.user.id))]); }, head: () => gameHead("Almaz əlavə et", "CLAN.AZ almaz daşlarının qiyməti, gücü və uğur şansının idarə edilməsi."), component: Page });
function Page() { const { user } = Route.useRouteContext(); return <AdminConsumables userId={user.id} kind="stone" />; }