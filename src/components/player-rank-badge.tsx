import { playerRank } from "@/lib/player-rank";

export function PlayerRankBadge({ points }: { points: number }) {
  const rank = playerRank(points);
  return <span className="game-player-rank game-stat">
    <svg className={`game-rank-badge game-rank-tier-${rank.tier}`} width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <rect className="game-rank-field" x="0.5" y="0.5" width="19" height="19" rx="1" />
      {rank.tier < 2 ? Array.from({ length: rank.marks }, (_, i) => {
        const y = 6 + i * 4;
        return <path key={i} d={`M4 ${y + 3} L10 ${y} L16 ${y + 3}`} fill="none" stroke="currentColor" strokeWidth="2" />;
      }) : Array.from({ length: rank.marks }, (_, i) => {
        const x = rank.marks === 1 ? 10 : (i % 2 === 0 ? 6 : 14);
        const y = rank.marks < 3 ? 10 : (i < 2 ? 6 : 14);
        return <path key={i} d="M0 -3.5 L1 -1 L3.5 -1 L1.5 0.7 L2.3 3.2 L0 1.7 L-2.3 3.2 L-1.5 0.7 L-3.5 -1 L-1 -1 Z" transform={`translate(${x} ${y}) scale(${rank.tier === 4 ? 1.7 : 1})`} fill="currentColor" />;
      })}
      {rank.tier === 3 && <path d="M2 2 V18 M18 2 V18" stroke="currentColor" />}
    </svg>
    <span>{rank.name}</span>
  </span>;
}