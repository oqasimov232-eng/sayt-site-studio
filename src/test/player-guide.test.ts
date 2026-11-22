import { describe, expect, it } from "vitest";
import { playerGuide, showPlayerGuide } from "../lib/player-guide";
const state = { level: 1, exp: 0, freeBonus: 0, bagCapacity: 24 };
describe("live player guide", () => {
  it("shows the welcome guide for level one", () => { expect(showPlayerGuide(1)).toBe(true); });
  it("removes the welcome guide starting at level two", () => {
    expect(showPlayerGuide(2)).toBe(false);
    expect(showPlayerGuide(3)).toBe(false);
    expect(showPlayerGuide(20)).toBe(false);
  });
  it("uses cumulative EXP for the next level", () => {
    expect(playerGuide(state).remainingExp).toBe(512);
    expect(playerGuide({ ...state, level: 2, exp: 1280 })).toMatchObject({ nextLevel: 3, remainingExp: 768 });
    expect(playerGuide({ ...state, level: 5, exp: 9000 }).remainingExp).toBe(7384);
  });
  it("uses actual capacity for full and almost full bags", () => {
    expect(playerGuide({ ...state, bagCount: 21 }).bag).toBe("available");
    expect(playerGuide({ ...state, bagCount: 22 }).bag).toBe("near-full");
    expect(playerGuide({ ...state, bagCount: 24 }).bag).toBe("full");
    expect(playerGuide({ ...state, bagCount: 26 }).bag).toBe("full");
  });
  it("does not treat pending inventory as empty", () => { expect(playerGuide(state).bag).toBe("unknown"); });
  it("uses actual unspent bonuses", () => {
    expect(playerGuide({ ...state, freeBonus: 35 }).bonus).toBe(35);
    expect(playerGuide(state).bonus).toBe(0);
  });
});
