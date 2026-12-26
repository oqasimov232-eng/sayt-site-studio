export const playerRanks = [
  { min: 0, name: "Əsgər", tier: 0, marks: 1 },
  { min: 100, name: "Baş Əsgər", tier: 0, marks: 2 },
  { min: 300, name: "Kiçik Çavuş", tier: 1, marks: 1 },
  { min: 600, name: "Çavuş", tier: 1, marks: 2 },
  { min: 1000, name: "Baş Çavuş", tier: 1, marks: 3 },
  { min: 2000, name: "Kiçik Leytenant", tier: 2, marks: 1 },
  { min: 3500, name: "Leytenant", tier: 2, marks: 2 },
  { min: 5500, name: "Baş Leytenant", tier: 2, marks: 3 },
  { min: 8000, name: "Kapitan", tier: 2, marks: 4 },
  { min: 12000, name: "Mayor", tier: 3, marks: 1 },
  { min: 18000, name: "Polkovnik-Leytenant", tier: 3, marks: 2 },
  { min: 26000, name: "Polkovnik", tier: 3, marks: 3 },
  { min: 40000, name: "General", tier: 4, marks: 1 },
] as const;

export function playerRank(points: number) {
  const value = Number.isFinite(points) ? Math.max(0, points) : 0;
  for (let i = playerRanks.length - 1; i >= 0; i--) {
    const rank = playerRanks[i];
    if (rank && value >= rank.min) return rank;
  }
  return playerRanks[0];
}