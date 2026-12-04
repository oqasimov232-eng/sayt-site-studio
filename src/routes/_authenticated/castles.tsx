import { createFileRoute, Link } from "@tanstack/react-router";
import { GameShell } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { castles } from "@/lib/castles-data";

export const Route = createFileRoute("/_authenticated/castles")({
  staticData: { sitemap: false },
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => gameHead("Qorxulu Qalalar", "CLAN.AZ Qorxulu Qalalar: The Castle of Light, Big Castle, Zombie Castle, Vip Castle, Dragon Castle və Royal Castle."),
  component: Castles,
});
function Castles() {
  const { user } = Route.useRouteContext();
  return <GameShell userId={user.id}><div className="castle-list"><h1 className="wap-title">Qorxulu Qalalar</h1>
    {castles.map((castle, i) => <div className="castle-list-band" key={castle.name}><div className="castle-list-row">
      <img src={castle.image} alt={castle.name} width={70} height={37} />
      <div><div>{castle.name}</div>{i === 0 ? <Link to="/castles/light">Qalaya giriş</Link> : i === 1 ? <Link to="/castles/big">Qalaya giriş</Link> : i === 2 ? <Link to="/castles/zombie">Qalaya giriş</Link> : i === 3 ? <Link to="/castles/vip">Qalaya giriş</Link> : i === 4 ? <Link to="/castles/dragon">Qalaya giriş</Link> : <><div className="castle-list-note">1vs1 turnir · hər gün 18:00</div><Link to="/castles/arena">Qalaya giriş</Link></>}</div>
    </div></div>)}
  </div></GameShell>;
}