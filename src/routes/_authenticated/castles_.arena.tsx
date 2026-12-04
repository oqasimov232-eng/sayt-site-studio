import { createFileRoute, Link } from "@tanstack/react-router";
import { GameShell } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { arenaLevelAllowed } from "@/lib/arena-access";

export const Route = createFileRoute("/_authenticated/castles_/arena")({
  staticData: { sitemap: false },
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => gameHead("Royal Castle", "CLAN.AZ Royal Castle — 1vs1 canlı qala döyüşü: qüllələr, Şah Qalası və döyüş kartları."),
  component: RoyalCastle,
});
function RoyalCastle() {
  const { user } = Route.useRouteContext();
  const profile = Route.useLoaderData();
  return <GameShell userId={user.id}><div className="castle-intro">
    <div><b>Royal Castle</b></div><div><b>Qalanın adı:</b> Royal Castle</div>
    <div><b>Haqqında:</b> Bu qalada başqa oyunçu ilə 1vs1 canlı döyüşə girirsiniz. Hər tərəfdə 2 müşahidə qülləsi və 1 Şah Qalası var. Enerji dolduqca döyüş kartlarını öz ərazinizə buraxırsınız: Skelet, Oxatan, Cəngavər, Qaniçən, Qolem və Alov Şarı. Rəqibin Şah Qalasını dağıdan qalib gəlir; 3 dəqiqə bitəndə daha çox qülləsi qalan tərəf udur.</div>
    <div><b>Turnir:</b> Hər gün saat 18:00–19:00. Otağa qoşulma 18:00–18:15; sonra oyunçular təsadüfi cütləşib 1vs1 döyüşür, uduzan çıxır, qaliblər növbəti turda qarşılaşır. Oyunçu sayı tək olanda biri növbəti tura döyüşsüz keçir. Başqalarının döyüşünü canlı izləmək olar. Sonda qalan çempion 5 qutunun hamısını açır.</div>
    <div><b>Giriş:</b> 4-cü səviyyə və yuxarı.</div>
    {arenaLevelAllowed(profile.level) ? <Link to="/castles/arena/play" className="castle-entry">Qalaya Giriş</Link> : <div className="arena-notice">Royal Castle yalnız 4-cü səviyyə və yuxarı oyunçular üçündür.</div>}
  </div></GameShell>;
}
