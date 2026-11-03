import { describe, expect, it } from "vitest";
import { levelForExp, levelPercent, levelTotalExp } from "../lib/level";

describe("cumulative doubling experience", () => {
  it("reaches level 2 at 512 total EXP", () => {
    expect(levelForExp(511)).toBe(1);
    expect(levelForExp(512)).toBe(2);
  });
  it("doubles the cumulative threshold for every later level", () => {
    expect([2, 3, 4, 5, 6].map(levelTotalExp)).toEqual([512, 2048, 4096, 8192, 16384]);
    for (let level = 3; level <= 30; level += 1) {
      expect(levelForExp(levelTotalExp(level) - 1)).toBe(level - 1);
      expect(levelForExp(levelTotalExp(level))).toBe(level);
    }
  });
  it("keeps cumulative experience and shows progress within the current level", () => {
    expect(levelPercent(2, 512)).toBe(0);
    expect(levelPercent(2, 1280)).toBe(50);
    expect(levelPercent(3, 3072)).toBe(50);
  });
});