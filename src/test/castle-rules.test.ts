import { describe, expect, it } from "vitest";
import { castleDirections, castleMobMatches } from "@/lib/castle-rules";
describe("Castle of Light", () => {
  it("starts at coordinate 1 with no backwards movement", () => {
    expect(castleDirections(1)).toEqual({ forward: true, back: false });
  });
  it("ends at 900 with backwards movement only", () => {
    expect(castleDirections(900)).toEqual({ forward: false, back: true });
  });
  it("allows both directions inside the castle", () => {
    expect(castleDirections(263)).toEqual({ forward: true, back: true });
  });
  it("encounters only the player's own level", () => {
    expect(castleMobMatches(14, 14)).toBe(true);
    expect(castleMobMatches(14, 13)).toBe(false);
    expect(castleMobMatches(14, 15)).toBe(false);
  });
});