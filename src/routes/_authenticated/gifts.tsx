import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameShell } from "@/components/game-shell";
import { profileQuery, gameHead } from "@/lib/game-data";
import { visualProductsQuery } from "@/lib/visual-products-data";
export const Route = createFileRoute("/_authenticated/gifts")({
  staticData: { sitemap: false }, validateSearch: (s: Record<string, unknown>): { to?: string } => typeof s["to"] === "string" ? { to: s["to"].slice(0, 15) } : {}, loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(visualProductsQuery)]); }, head: () => gameHead("Hədiyyə ver", "CLAN.AZ hədiyyə kataloqu və dostlara hədiyyə göndərmə."), component: Gifts });
function Gifts() {
  const { user } = Route.useRouteContext(); const { to } = Route.useSearch(); const { data } = useSuspenseQuery(visualProductsQuery); const gifts = data.filter(p => p.kind === "gift" && p.in_shop);
  return <GameShell userId={user.id}><div className="shop-service-content"><div className="service-caption">Cemi: ({gifts.length}) hediyye var.</div>
    {gifts.map((gift, i) => <div className="gift-catalog-row" key={gift.id}><span>{i + 1}.-</span><Link to="/gift/$id" params={{ id: gift.id }} search={to ? { to } : {}} aria-label={`Hədiyyə ${i + 1}, ${gift.price_brilliant} Brilliant`}><img className="visual-product-image" src={gift.image_url} alt={`Hədiyyə ${i + 1}`} /></Link></div>)}
    <div className="game-row"><Link to="/shop">Merkez dükan</Link></div></div></GameShell>;
}