import { battleLineParts } from "@/lib/battle-line";

export function BattleLine({ line }: { line: string }) {
  return <>{battleLineParts(line).map((part, i) =>
    part.kind === "zone" ? <i className="game-battle-zone" key={i}>{part.text}</i>
    : part.kind === "damage" ? <b className="game-battle-damage" key={i}>{part.text}</b>
    : part.kind === "crit" ? <b className="game-battle-crit" key={i}>{part.text}</b>
    : part.kind === "evade" ? <span className="game-battle-evade" key={i}>{part.text}</span>
    : <span key={i}>{part.text}</span>)}</>;
}
