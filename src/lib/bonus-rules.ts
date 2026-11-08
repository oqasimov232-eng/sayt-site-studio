export const levelBonusTotal = (lvl: number) => (lvl <= 1 ? 0 : lvl === 2 ? 10 : lvl === 3 ? 20 : 35 + 15 * (lvl - 4));
export const freeBonus = (p: { level: number; bonus_spent: number }) => Math.max(0, levelBonusTotal(p.level) - p.bonus_spent);
export const formatCost = (formatCount: number) => (formatCount > 0 ? 200 : 0);
export const formatMinLevel = 5;
