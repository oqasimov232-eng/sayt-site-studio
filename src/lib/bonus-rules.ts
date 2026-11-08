export const levelBonusTotal = (lvl: number) => {
  if (lvl <= 1) return 0;
  if (lvl === 2) return 10;
  const n = Math.floor(lvl) - 3;
  return 30 + n * 35 + 15 * n * (n - 1) / 2;
};
export const freeBonus = (p: { level: number; bonus_spent: number }) => Math.max(0, levelBonusTotal(p.level) - p.bonus_spent);
export const formatCost = (formatCount: number) => (formatCount > 0 ? 200 : 0);
export const formatMinLevel = 5;
