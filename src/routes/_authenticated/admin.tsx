import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { gameAssets as a } from "@/lib/game-assets";
import { isAdminQuery } from "@/lib/items-data";

export const Route = createFileRoute("/_authenticated/admin")({
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(isAdminQuery(context.user.id))]); },
  head: () => gameHead("Admin panel", "Əşya və mob idarəetməsi."), component: AdminHome,
});

function AdminHome() {
  const { user } = Route.useRouteContext();
  const { data: isAdmin } = useSuspenseQuery(isAdminQuery(user.id));
  return <GameShell userId={user.id}>
    <GameRow icon={a.admin}><strong>Admin panel</strong></GameRow><div className="wap-divider" />
    {isAdmin ? <>
      <GameRow icon={a.shop}><Link to="/admin-items">Əşya əlavə et</Link></GameRow>
      <GameRow icon={a.shop}><Link to="/admin-stones">Almaz əlavə et</Link></GameRow>
      <GameRow icon={a.shop}><Link to="/admin-potions">Məcun əlavə et</Link></GameRow>
      <GameRow icon={a.chat}><Link to="/admin-smileys">Smaylik əlavə et</Link></GameRow>
      <GameRow icon={a.clan}><Link to="/admin-clans">Klan Znakları</Link></GameRow>
       <GameRow icon={a.shop}><Link to="/admin-gifts">Hədiyyə əlavə et</Link></GameRow>
       <GameRow icon={a.warrior}><Link to="/admin-avatars">Avatar əlavə et</Link></GameRow>
      <GameRow icon={a.mob}><Link to="/admin-mobs">Mob əlavə et</Link></GameRow>
      <GameRow icon={a.warrior}><Link to="/admin-players">Oyunçu redaktə et</Link></GameRow>
    </> : <p className="game-inset">Bu bölmə yalnız administrator üçündür.</p>}
  </GameShell>;
}
