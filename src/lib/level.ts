export const levelTotalExp = (level: number) => 512 * (2 ** Math.max(level - 1, 0) - 1);
export const levelStepExp = (level: number) => 512 * 2 ** Math.max(level - 1, 0);
export const levelPercent = (level: number, exp: number) => {
  const start = levelTotalExp(level);
  const step = levelStepExp(level);
  return Math.min(100, Math.max(0, Math.floor(((exp - start) / step) * 100)));
};
