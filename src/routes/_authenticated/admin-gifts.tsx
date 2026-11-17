import { createFileRoute } from "@tanstack/react-router";
import { AdminVisualProducts } from "@/components/admin-visual-products";
import { profileQuery, gameHead } from "@/lib/game-data";
import { isAdminQuery } from "@/lib/items-data";
import { visualProductsQuery } from "@/lib/visual-products-data";
export const Route = createFileRoute("/_authenticated/admin-gifts")({
  staticData: { sitemap: false }, loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(isAdminQuery(context.user.id)), context.queryClient.ensureQueryData(visualProductsQuery)]); }, head: () => gameHead("Hədiyyə əlavə et", "CLAN.AZ hədiyyə şəkilləri və Brilliant qiymətlərinin idarəsi."), component: Page });
function Page() { const { user } = Route.useRouteContext(); return <AdminVisualProducts userId={user.id} kind="gift" />; }