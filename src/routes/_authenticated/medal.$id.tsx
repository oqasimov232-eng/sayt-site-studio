import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameShell } from "@/components/game-shell";
import { Button } from "@/components/ui/button";
import { gameHead, profileQuery } from "@/lib/game-data";
import { medalAwardQuery } from "@/lib/medals-data";

export const Route = createFileRoute("/_authenticated/medal/$id")({
  staticData: { sitemap: false },
  loader: async ({ context, params }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(medalAwardQuery(params.id))]); },
  head: () => gameHead("Medal", "Döyüşçünün qazandığı medal, verilmə səbəbi və tarixi."), component: MedalPage,
});
const fmt = (iso: string) => new Date(iso).toLocaleString("az-AZ", { timeZone: "Asia/Baku", day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).replace(",", " |");
function MedalPage() {
  const { user } = Route.useRouteContext(); const { id } = Route.useParams();
  const { data: award } = useSuspenseQuery(medalAwardQuery(id));
  const medal = award.game_medals; const owner = award.profiles;
  if (!medal || !owner) return <GameShell userId={user.id}><p className="game-inset">Medal tapılmadı.</p></GameShell>;
  return <GameShell userId={user.id}>
    <div className="medal-detail">
      <img src={medal.image_url} alt={medal.name} />
      <div className="medal-detail-lines">
        <div><b>Legeb:</b> <Link to="/warrior" search={{ id: owner.id }}>{owner.login}</Link> [{owner.level}]</div>
        <div><b>Verilme sebebi:</b> {medal.reason}</div>
        <div><b>Tarix:</b> {fmt(award.awarded_at)}</div>
      </div>
    </div>
    <div className="medal-detail-back"><Button variant="wap" onClick={() => window.history.back()}>Geri</Button></div>
  </GameShell>;
}
