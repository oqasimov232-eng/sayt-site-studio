import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { adminPositions, isAdminPosition, positionLabel } from "@/lib/player-position";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { gameAssets as a } from "@/lib/game-assets";
import { isAdminQuery } from "@/lib/items-data";

export const Route = createFileRoute("/_authenticated/admin")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(isAdminQuery(context.user.id))]); },
  head: () => gameHead("Admin panel", "Əşya və mob idarəetməsi."), component: AdminHome,
});

function AdminHome() {
  const { user } = Route.useRouteContext();
  const { data: isAdmin } = useSuspenseQuery(isAdminQuery(user.id));
  const { data: profile } = useSuspenseQuery(profileQuery(user.id));
  const cache = useQueryClient();
  const [position, setPosition] = useState(profile.side);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  return <GameShell userId={user.id}>
    <GameRow icon={a.admin}><strong>Admin panel</strong></GameRow><div className="wap-divider" />
    {isAdmin ? <>
      <GameRow icon={a.warrior}><strong>Adminin mövqeyi</strong></GameRow>
      <form className="game-inset game-admin-form" onSubmit={async e => {
        e.preventDefault();
        if (busy || !isAdminPosition(position)) return;
        setBusy(true); setMessage("");
        try {
          const { error } = await supabase.rpc("admin_set_position", { _side: position });
          if (error) throw error;
          await cache.invalidateQueries();
          setMessage("Mövqe yadda saxlandı");
        } catch (error) { setMessage(error instanceof Error ? error.message : "Mövqe dəyişmədi"); }
        finally { setBusy(false); }
      }}>
        <label>Mövqe<select className="wap-input" value={position} disabled={busy} onChange={e => setPosition(e.target.value)}>{adminPositions.map(side => <option key={side} value={side}>{positionLabel(side)}</option>)}</select></label>
        <Button variant="wap" type="submit" disabled={busy}>{busy ? "Gözləyin..." : "Yadda saxla"}</Button>
        {message && <p role="status">{message}</p>}
      </form>
      <GameRow icon={a.shop}><Link to="/admin-items">Əşya əlavə et</Link></GameRow>
      <GameRow icon={a.shop}><Link to="/admin-stones">Almaz əlavə et</Link></GameRow>
      <GameRow icon={a.shop}><Link to="/admin-potions">Məcun əlavə et</Link></GameRow>
      <GameRow icon={a.chat}><Link to="/admin-smileys">Smaylik əlavə et</Link></GameRow>
      <GameRow icon={a.shop}><Link to="/admin-medals">Medal əlavə et</Link></GameRow>
      <GameRow icon={a.clan}><Link to="/admin-clans">Klan Znakları</Link></GameRow>
       <GameRow icon={a.shop}><Link to="/admin-gifts">Hədiyyə əlavə et</Link></GameRow>
       <GameRow icon={a.warrior}><Link to="/admin-avatars">Avatar əlavə et</Link></GameRow>
      <GameRow icon={a.mob}><Link to="/admin-mobs">Mob əlavə et</Link></GameRow>
      <GameRow icon={a.warrior}><Link to="/admin-players">Oyunçu redaktə et</Link></GameRow>
      <GameRow icon={a.chat}><Link to="/admin-moderation">Çat, forum və məktub nəzarəti</Link></GameRow>
      <GameRow icon={a.chat}><Link to="/admin-reports">Şikayətlər</Link></GameRow>
    </> : <p className="game-inset">Bu bölmə yalnız administrator üçündür.</p>}
  </GameShell>;
}
