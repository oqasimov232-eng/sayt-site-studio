import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GamePagination } from "./game-pagination";
import { GameShell } from "./game-shell";
import { PlayerName } from "./player-name";
import { PvpStrikeLine } from "./pvp-room";
import { Button } from "./ui/button";
import { pvpWatchQuery } from "@/lib/pvp-data";

export function PvpSpectator({ id, userId }: { id: string; userId: string }) {
  const { data, refetch, isFetching } = useSuspenseQuery(pvpWatchQuery(id));
  const battle = data.battle;
  const [page, setPage] = useState(1);
  const fighters = data.members.filter(member => member.fighting);
  return <GameShell userId={userId}>
    <div className="wap-title">Döyüş</div>
    <div className="game-row"><Button variant="ghost" className="game-text-link" disabled={isFetching} onClick={() => void refetch()}>{isFetching ? "Yenilənir..." : "Yenilə"}</Button></div>
    <div className="game-battle-round">{battle.status === "active" ? `Raund: ${battle.round}` : "Döyüş bitib"}</div>
    {[0, 1].map((team, index) => <div key={team}>
      {index === 1 && <div className="game-battle-vs">VS</div>}
      {fighters.filter(member => member.team === team).map(member => <div className="game-inset pvp-strike-member" key={member.user_id}>
        <Link to="/warrior" search={{ id: member.user_id }}><PlayerName id={member.user_id} player={member}>{member.login}</PlayerName></Link> [{member.level}] ({member.hp}/{member.max_hp})
        <div className="pvp-hp"><progress aria-label={`${member.login} can`} value={member.hp} max={member.max_hp} /></div>
      </div>)}
    </div>)}
    <div className="wap-title">Oyunun gedişatı</div>
    <div className="game-inset">{battle.log.length === 0 ? <p>Hələ zərbə vurulmayıb.</p> : battle.log.slice((page - 1) * 5, page * 5).map(round => <div key={round.round}><b>Raund {round.round}</b>{round.lines.map((line, index) => <div key={index}><PvpStrikeLine line={line} players={data.members} /></div>)}</div>)}<GamePagination classic page={page} pages={Math.ceil(battle.log.length / 5)} onChange={setPage} /></div>
    <div className="game-row"><Link to="/arena">Arenaya qayıt</Link></div>
  </GameShell>;
}
