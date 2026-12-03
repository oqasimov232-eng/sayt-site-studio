import { createFileRoute, Link } from "@tanstack/react-router";
import { GameShell } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";

export const Route = createFileRoute("/_authenticated/castles_/arena")({
  staticData: { sitemap: false },
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => gameHead("Royal Castle", "CLAN.AZ Royal Castle — 1vs1 canlı qala döyüşü: qüllələr, Şah Qalası və döyüş kartları."),
  component: RoyalCastle,
});
function RoyalCastle() {
  const { user } = Route.useRouteContext();
  return <GameShell userId={user.id}><div className="castle-intro">
    <div><b>Royal Castle</b></div><div><b>Qalanın adı:</b> Royal Castle</div>
    <div><b>Haqqında:</b> Bu qalada başqa oyunçu ilə 1vs1 canlı döyüşə girirsiniz. Hər tərəfdə 2 müşahidə qülləsi və 1 Şah Qalası var. Enerji dolduqca döyüş kartlarını sol və ya sağ cığıra buraxırsınız: Skelet, Oxatan, Cəngavər, Qaniçən, Qolem və Alov Şarı. Rəqibin Şah Qalasını dağıdan qalib gəlir; 3 dəqiqə bitəndə daha çox qülləsi qalan tərəf udur. Son 1 dəqiqədə enerji 2 qat sürətlə dolur.</div>
    <Link to="/castles/arena/play" className="castle-entry">Qalaya Giriş</Link>
  </div></GameShell>;
}
