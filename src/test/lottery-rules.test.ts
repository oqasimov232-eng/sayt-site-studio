import { describe, expect, it } from "vitest";
import { LOTTERY_PRICE, LOTTERY_LIMIT, lotteryChance, lotteryFee, lotteryPrize, lotteryRemaining } from "@/lib/lottery-rules";
describe("gold lottery rules", () => {
  it("one ticket costs 20,000 gold", () => expect(LOTTERY_PRICE).toBe(20000));
  it("limits a player to five tickets", () => { expect(LOTTERY_LIMIT).toBe(5); expect(lotteryRemaining(5)).toBe(0); });
  it("does not draw with one participant", () => expect(lotteryPrize(100000, 1)).toBe(0));
  it("burns 20% for two participants", () => { expect(lotteryFee(2)).toBe(20); expect(lotteryPrize(200000, 2)).toBe(160000); });
  it("burns 35% for three participants", () => expect(lotteryPrize(300000, 3)).toBe(195000));
  it("burns 50% for four or more", () => { expect(lotteryPrize(400000, 4)).toBe(200000); expect(lotteryPrize(500000, 5)).toBe(250000); });
  it("shows a one-ticket player against five tickets as 1/6", () => expect(lotteryChance(1, 6)).toBeCloseTo(16.6666667));
});