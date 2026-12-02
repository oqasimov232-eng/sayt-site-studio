import { createFileRoute, Link } from "@tanstack/react-router";
import { GameShell } from "@/components/game-shell";
import { useEffect, useState } from "react";
import { gameHead, profileQuery } from "@/lib/game-data";

export const Route = createFileRoute("/_authenticated/castles_/big")({
  staticData: { sitemap: false },
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => gameHead("Big Castle", "CLAN.AZ Big Castle — X/Y xəritəsi, maneələr, sandıq və açarlar."),
  component: BigCastle,
});
function BigCastle() {
  const { user } = Route.useRouteContext();
  const [time, setTime] = useState("");
  useEffect(() => {
    const update = () => setTime(new Date().toLocaleTimeString("az-AZ", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Baku" }));
    update(); const timer = setInterval(update, 60000); return () => clearInterval(timer);
  }, []);
  return <GameShell userId={user.id}><div className="castle-intro big-castle-intro">
    <div><b>Big Castle</b></div><div><b>Qalanın adı:</b> Big Castle</div>
    <div><b>Haqqında:</b> Siz bu qalada sandıqlar axtaracaqsınız. Sandığın içində əşya, 5% və ya 10%-lik sehirli məcun, nadir Ağ Almaz, yaxud 30, 40, 50 və ya 100 təcrübədən biri olacaq; bəzən sandıq boş da çıxa bilər. Bunun üçün maneələrin üstünə vurmalısınız. Əvvəl sandığı, sonra isə onun kilidini açan açarı tapmalısınız. Bu halda qalanı qoruyan moblar sizə hücum edəcək.</div>
    <div><b>Qala gün ərzində hər zaman aktiv olur</b></div>
    <div className="big-castle-clock">Hazırki saat {time}</div>
    <Link to="/castles/big/explore" className="castle-entry">Qalaya Giriş</Link>
  </div></GameShell>;
}
