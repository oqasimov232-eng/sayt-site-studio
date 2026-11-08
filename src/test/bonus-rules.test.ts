import { describe, it, expect } from "vitest";
import { levelBonusTotal, formatCost } from "@/lib/bonus-rules";
describe("bonus", () => {
  it("level table", () => { expect([1,2,3,4,5,20].map(levelBonusTotal)).toEqual([0,10,20,35,50,275]); });
  it("format cost", () => { expect(formatCost(0)).toBe(0); expect(formatCost(1)).toBe(200); });
});
