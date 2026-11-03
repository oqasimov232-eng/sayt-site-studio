export const levelTotalExp = (level: number) => level <= 1 ? 0 : level === 2 ? 512 : 512 * 2 ** (level - 1);
export const levelStepExp = (level: number) => levelTotalExp(level + 1) - levelTotalExp(level);
export const levelForExp = (exp: number) => {
  let level = 1;
  while (exp >= levelTotalExp(level + 1)) level += 1;
  return level;
};
export const levelPercent = (level: number, exp: number) => {
  const start = levelTotalExp(level);
  const step = levelStepExp(level);
  return Math.min(100, Math.max(0, Math.floor(((exp - start) / step) * 100)));
};
