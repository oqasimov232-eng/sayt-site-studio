import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameShell } from "@/components/game-shell";
import { PlayerName } from "@/components/player-name";
import { NavigationError } from "@/components/navigation-error";
import { gameHead, profileQuery } from "@/lib/game-data";
import { staffListQuery } from "@/lib/staff-data";
import { staffRoleLabel } from "@/lib/staff-rules";

export const Route = createFileRoute("/_authenticated/staff")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(staffListQuery)]); },
  head: () => gameHead("İdarə Heyyətləri", "Oyunun administratoru və otaq nəzarətçiləri."), component: Staff,
  errorComponent: NavigationError,
  notFoundComponent: () => <div role="alert">Səhifə tapılmadı.</div>,
});

function Staff() {
  const { user } = Route.useRouteContext();
  const { data: staff } = useSuspenseQuery(staffListQuery);
  const orderedStaff = [...staff].sort((a, b) => Number(b.role === "admin") - Number(a.role === "admin"));
  return <GameShell userId={user.id}>
    <div className="wap-title staff-title">İdarə Heyyətləri</div>
    {orderedStaff.map(s => <div className="game-online-player staff-row" key={s.id}><Link className={s.side === "vampir" ? "game-vampire-name" : "game-player-name"} to="/warrior" search={{ id: s.id }}><PlayerName player={s} /></Link><span className="staff-role">({s.role === "admin" ? "Admin" : staffRoleLabel(s.role)})</span></div>)}
  </GameShell>;
}
