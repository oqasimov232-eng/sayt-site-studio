import { PlayerName } from "@/components/player-name";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameShell } from "@/components/game-shell";
import { arenaQuery, gameHead, profileQuery } from "@/lib/game-data";
import { mobNameClass } from "@/lib/mob-name";
import { pvpArenaQuery } from "@/lib/pvp-data";

export const Route = createFileRoute("/_authenticated/arena")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(arenaQuery),context.queryClient.ensureQueryData(pvpArenaQuery)]); },
  head: () => gameHead("Arena", "Hazırda bir-biri ilə və moblarla döyüşən oyunçular."), component: Arena,
});

function Arena() {
  const { user } = Route.useRouteContext();
  const { data: list } = useSuspenseQuery(arenaQuery);
  const { data: duels } = useSuspenseQuery(pvpArenaQuery);
  return <GameShell userId={user.id}>
    <div className="game-mob-title">Arena ({list.length+duels.length})</div><div className="wap-divider" />
    {duels.map(b=><div key={b.id} className="game-battle-box">{[0,1].map(team=><span key={team}>{team===1 && <> vs </>}{b.members.filter(p=>p.team===team).map((p,i)=><span key={p.user_id}>{i>0 && ", "}<Link to="/warrior" search={{ id:p.user_id }}><PlayerName id={p.user_id} player={p}>{p.login}</PlayerName></Link> [{p.level}]({p.hp}/{p.max_hp})</span>)}</span>)} <Link to="/pvp/$id/watch" params={{ id:b.id }}>[İzlə]</Link></div>)}
    {list.length === 0 && duels.length === 0 && <p className="game-inset">Hazırda arenada heç kim yoxdur.</p>}
    {list.map((b) => {
      const p = b.profile; const m = b.mob;
      return <div key={b.id} className="game-battle-box"><Link to="/warrior" search={{ id: b.user_id }}><PlayerName id={b.user_id} player={p}>{p.login}</PlayerName></Link> [{p.level}]{!b.vip && <>({b.player_hp}/{b.player_max})</>} vs <Link to="/mob/$id" params={{ id: m.id }} search={{ any: 1 }} className={`arena-mob-name ${b.vip ? "vip-blue" : "text-primary"}`}><b className={b.vip ? "" : mobNameClass(m.name)}>{b.vip ? "Auto_bot" : m.name} [{m.level}]</b></Link>{!b.vip && <>({b.mob_hp}/{b.mob_max})</>}</div>;
    })}
  </GameShell>;
}
