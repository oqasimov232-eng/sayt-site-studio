import { PlayerName } from "@/components/player-name";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameShell } from "@/components/game-shell";
import { arenaQuery, gameHead, profileQuery } from "@/lib/game-data";
import { mobNameClass } from "@/lib/mob-name";

export const Route = createFileRoute("/_authenticated/arena")({
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(arenaQuery)]); },
  head: () => gameHead("Arena", "Hazırda moblarla döyüşən oyunçular."), component: Arena,
});

function Arena() {
  const { user } = Route.useRouteContext();
  const { data: list } = useSuspenseQuery(arenaQuery);
  return <GameShell userId={user.id}>
    <div className="game-mob-title">Arena ({list.length})</div><div className="wap-divider" />
    {list.length === 0 ? <p className="game-inset">Hazırda arenada heç kim yoxdur.</p> : list.map((b) => {
      const p = b.profiles as { login: string; level: number; side: string } | null; const m = b.game_mobs as { name: string; level: number } | null;
      return <div key={b.id} className="game-battle-box"><PlayerName id={b.user_id} player={p}>{p?.login}</PlayerName> [{p?.level}]({b.player_hp}/{b.player_max}) vs <b className={mobNameClass(m?.name)}>{m?.name} [{m?.level}]</b>({b.mob_hp}/{b.mob_max})</div>;
    })}
  </GameShell>;
}
