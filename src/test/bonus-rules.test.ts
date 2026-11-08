import { describe, it, expect } from "vitest";
import { levelBonusTotal, freeBonus, formatCost } from "@/lib/bonus-rules";
describe("bonus", () => {
  it("cumulative level table honors confirmed level fourteen total", () => { expect([1,2,3,4,5,6,14,20].map(levelBonusTotal)).toEqual([0,10,30,65,115,180,950,2375]); });
  it("keeps spent level-five points and grants only the new 65 points at level six", () => { expect(freeBonus({ level: 6, bonus_spent: 115 })).toBe(65); });
  it("returns all cumulative points after format", () => { expect(freeBonus({ level: 14, bonus_spent: 0 })).toBe(950); });
  it("format cost", () => { expect(formatCost(0)).toBe(0); expect(formatCost(1)).toBe(200); });
});
