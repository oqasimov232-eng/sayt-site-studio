import { useId } from "react";
import { playerRank } from "@/lib/player-rank";

export function PlayerRankBadge({ points }: { points: number }) {
  const rank = playerRank(points);
  const id = useId().replace(/:/g, "");
  return <span className="game-player-rank game-stat">
    <svg className={`game-rank-badge game-rank-tier-${rank.tier}`} width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-metal`} x2="0.8" y2="1"><stop stopColor="var(--game-rank-light)" /><stop offset=".45" stopColor="currentColor" /><stop offset="1" stopColor="var(--game-rank-dark)" /></linearGradient>
        <linearGradient id={`${id}-field`} x2="1" y2="1"><stop stopColor="var(--game-rank-field)" /><stop offset="1" stopColor="var(--game-rank-shadow)" /></linearGradient>
      </defs>
      <rect x=".5" y=".5" width="23" height="23" rx="3" fill={`url(#${id}-metal)`} />
      <rect x="2" y="2" width="20" height="20" rx="2" fill={`url(#${id}-field)`} />
      <path d="M4 9 V4 H9 M15 4 H20 V9 M4 15 V20 H9 M15 20 H20 V15" fill="none" stroke={`url(#${id}-metal)`} strokeWidth=".7" opacity=".8" />
      <g fill={`url(#${id}-metal)`} stroke="var(--game-rank-dark)" strokeWidth=".4" strokeLinejoin="round">
      {rank.tier < 2 ? Array.from({ length: rank.marks }, (_, i) => {
        const y = 9 - (rank.marks - 1) * 2 + i * 4;
        return <path key={i} d={`M6 ${y + 4} L12 ${y} L18 ${y + 4} V${y + 6} L12 ${y + 2} L6 ${y + 6} Z`} />;
      }) : rank.tier === 2 ? Array.from({ length: rank.marks }, (_, i) => {
        const x = rank.marks === 1 ? 12 : (i % 2 === 0 ? 8 : 16);
        const y = rank.marks < 3 ? 12 : (i < 2 ? 8 : 16);
        return <path key={i} d="M0 -4 L3 0 L0 4 L-3 0 Z M0 -2 V2" transform={`translate(${rank.marks === 3 && i === 2 ? 12 : x} ${y})`} />;
      }) : rank.tier === 3 ? <>
        <path d="M6 5 L16 15 L18 14 L19 15 L15 19 L14 18 L15 16 L5 6 Z M18 5 L8 15 L6 14 L5 15 L9 19 L10 18 L9 16 L19 6 Z" />
        {Array.from({ length: rank.marks }, (_, i) => <circle key={i} cx={12 + (i - (rank.marks - 1) / 2) * 4} cy="5" r="1.25" />)}
        {rank.marks > 1 && <path d="M4 11 Q2 18 10 21 M20 11 Q22 18 14 21" fill="none" stroke="currentColor" strokeWidth="1" />}
      </> : <>
        <path d="M7 15 L5 8 L9 11 L12 6 L15 11 L19 8 L17 15 Z M7 17 H17 V19 H7 Z" />
        <path d="M4 10 Q2 18 9 21 M20 10 Q22 18 15 21 M4 13 L6 14 M4 16 L7 17 M20 13 L18 14 M20 16 L17 17" fill="none" stroke="currentColor" strokeWidth="1" />
      </>}
      {rank.tier === 1 && <path d="M9 4 H15 L12 6 Z" />}
      </g>
    </svg>
    <span>{rank.name}</span>
  </span>;
}