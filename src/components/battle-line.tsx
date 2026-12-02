import { battleLineParts, battleNameParts } from "@/lib/battle-line";
import { PlayerName } from "./player-name";

export type BattleFighter = { user_id: string; login: string; side: string };
export function BattleLine({ line, players }: { line: string; players?: readonly BattleFighter[] | undefined }) {
  const logins = players?.map(p => p.login) ?? [];
  const plain = (text: string, key: number) => !players?.length ? <span key={key}>{text}</span>
    : <span key={key}>{battleNameParts(text, logins).map((n, j) => { const f = n.login ? players.find(p => p.login === n.login) : undefined; return f ? <PlayerName key={j} id={f.user_id} player={{ login: f.login, side: f.side }}>{f.login}</PlayerName> : n.text; })}</span>;
  return <>{battleLineParts(line).map((part, i) =>
    part.kind === "zone" ? <i className="game-battle-zone" key={i}>{part.text}</i>
    : part.kind === "damage" ? <b className="game-battle-damage" key={i}>{part.text}</b>
    : part.kind === "crit" ? <b className="game-battle-crit" key={i}>{part.text}</b>
    : part.kind === "evade" ? <span className="game-battle-evade" key={i}>{part.text}</span>
    : plain(part.text, i))}</>;
}
