import { levelTotalExp } from "./level";

export function showPlayerGuide(level: number) { return level === 1; }

export type GuideState = { level: number; exp: number; freeBonus: number; bagCount?: number | undefined; bagCapacity: number };
/** Presentation only; never changes rewards or player state. */
export function playerGuide(s: GuideState) {
  return {
    nextLevel: s.level + 1,
    remainingExp: Math.max(0, levelTotalExp(s.level + 1) - s.exp),
    bonus: Math.max(0, s.freeBonus),
    bag: s.bagCount === undefined ? "unknown" as const : s.bagCount >= s.bagCapacity ? "full" as const : s.bagCount >= Math.ceil(s.bagCapacity * 0.9) ? "near-full" as const : "available" as const,
  };
}
