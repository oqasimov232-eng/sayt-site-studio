import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameShell, GameRow } from "@/components/game-shell";
import { PlayerName } from "@/components/player-name";
import { NavigationError } from "@/components/navigation-error";
import { gameHead, profileQuery } from "@/lib/game-data";
import { gameAssets as a } from "@/lib/game-assets";
import { staffListQuery } from "@/lib/staff-data";
import { staffRoleLabel } from "@/lib/staff-rules";

export const Route = createFileRoute("/_authenticated/staff")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(staffListQuery)]); },
  head: () => gameHead("İdarə heyəti", "Oyunun idarə heyəti."), component: Staff,
  errorComponent: NavigationError,
  notFoundComponent: () => <div role="alert">Səhifə tapılmadı.</div>,
});

function Staff() {
  const { user } = Route.useRouteContext();
  const { data: staff } = useSuspenseQuery(staffListQuery);
  return <GameShell userId={user.id}>
    <div className="wap-title">İdare heyeti</div>
    {staff.map(s => <div className="game-online-player" key={s.id}><Link className={s.side === "vampir" ? "game-vampire-name" : "game-player-name"} to="/warrior" search={{ id: s.id }}><PlayerName player={s} /></Link> ({staffRoleLabel(s.role)})</div>)}
    <p className="game-inset">Oyunla bağlı sual və təkliflər üçün <b>Admin</b> nikinə yazın.</p>
    <GameRow icon={a.rules}><Link to="/contact">Adminle elaqe</Link></GameRow>
  </GameShell>;
}
