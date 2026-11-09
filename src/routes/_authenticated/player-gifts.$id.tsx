import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameShell } from "@/components/game-shell";
import { profileQuery, gameHead } from "@/lib/game-data";
import { giftsQuery } from "@/lib/visual-products-data";
export const Route = createFileRoute("/_authenticated/player-gifts/$id")({ loader: async ({ context, params }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(profileQuery(params.id)), context.queryClient.ensureQueryData(giftsQuery(params.id))]); }, head: () => gameHead("Oyunçunun hədiyyələri", "CLAN.AZ oyunçunun hədiyyələri, göndərənlər və ürək sözləri."), component: PlayerGifts });
function PlayerGifts() {
  const { user } = Route.useRouteContext(); const { id } = Route.useParams(); const { data: p } = useSuspenseQuery(profileQuery(id)); const { data: gifts } = useSuspenseQuery(giftsQuery(id));
  return <GameShell userId={user.id}><div className="shop-service-content"><div className="service-caption"><span className={p.side === "vampir" ? "game-vampire-name" : "game-player-name"}>{p.login} [{p.level}]</span>, - hediyyeleri.</div><div className="service-caption">Hediyye sayı: ({gifts.length})</div>
    {gifts.map(g => <div className="visual-product-row received-gift" key={g.id}><img className="visual-product-image" src={g.image_url} alt="Hədiyyə" /><div><p>{g.note}</p><div>Kimden: {g.profiles && <Link to="/warrior" search={{ id: g.sender_id }}>{g.profiles.login} [{g.profiles.level}]</Link>}</div><time dateTime={g.created_at}>{new Date(g.created_at).toLocaleString("az-AZ", { timeZone: "Asia/Baku", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}</time></div></div>)}
    <div className="game-row"><Link to="/gifts" search={{ to: p.login }}>[Hediyye ver]</Link></div><div className="game-row"><Link to="/warrior" search={{ id }}>Geri</Link></div>
  </div></GameShell>;
}