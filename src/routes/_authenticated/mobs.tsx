import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameShell } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { wildMobsQuery } from "@/lib/mobs-data";
import { mobNameClass } from "@/lib/mob-name";

export const Route = createFileRoute("/_authenticated/mobs")({
  staticData: { sitemap: false },
  loader: async ({ context }) => {
    const p = await context.queryClient.ensureQueryData(profileQuery(context.user.id));
    await context.queryClient.ensureQueryData(wildMobsQuery(p.level));
  },
  head: () => gameHead("Vəhşi Moblar", "Səviyyənizə uyğun vəhşi moblar."), component: Mobs,
});

function Mobs() {
  const { user } = Route.useRouteContext();
  const { data: p } = useSuspenseQuery(profileQuery(user.id));
  const { data: mobs } = useSuspenseQuery(wildMobsQuery(p.level));
  return <GameShell userId={user.id}>
    <div className="game-mob-title">Vəhşi Moblar</div><div className="wap-divider" />
    {mobs.length === 0 ? <p className="game-inset">Hələ mob yoxdur.</p> : mobs.map((m) =>
      <Link key={m.id} to="/mob/$id" params={{ id: m.id }} className="game-mob-card">
        {m.image_url && <img src={m.image_url} alt="" style={{ width: 44 * (m.image_scale ?? 100) / 100, height: 44 * (m.image_scale ?? 100) / 100 }} />}<span className={mobNameClass(m.name)}>{m.name} [{m.level}]</span>
      </Link>)}
  </GameShell>;
}
