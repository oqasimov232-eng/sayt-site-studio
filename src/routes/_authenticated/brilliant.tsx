import { createFileRoute, Link } from "@tanstack/react-router";
import { GameShell } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { brilliantTariff } from "@/lib/brilliant-rules";

export const Route = createFileRoute("/_authenticated/brilliant")({
  staticData: { sitemap: false },
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => gameHead("Brilliant hesabını artır", "CLAN.AZ Brilliant hesabı üçün ödəniş üsulu və Portmanat tarifi."),
  component: Brilliant,
});

function Brilliant() {
  const { user } = Route.useRouteContext();
  return <GameShell userId={user.id}>
    <section className="game-brilliant-content">
      <h1 className="wap-title">Ödəniş üsulunu seçin</h1>
      <p className="game-brilliant-copy">
        Portmanat kodla tarif: <strong>{brilliantTariff.azn}AZN - {brilliantTariff.brilliant} brilliant</strong><br />
        Portmanat ilə brilliant yükləmək üçün Emanat və Paypoint aparatlarından Ödəmə kartlarına daxil olub Portmanat hesabına birbaşa ...... mobil nömrəsini yığaraq hesabınıza brilliant yükləyə bilərsiniz.Brilliant yüklənənə qədər çeki atmayın
      </p>
      <div className="game-brilliant-contact"><Link to="/contact" className="game-text-link">Adminlə əlaqə: ......</Link></div>
    </section>
  </GameShell>;
}