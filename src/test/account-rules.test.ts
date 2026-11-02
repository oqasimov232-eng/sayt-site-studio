import { describe, expect, it } from "vitest";
import { renameBalanceError, renameCost, canSwapSide } from "@/lib/account-rules";
describe("Account rules", () => {
  it("requires exactly 50 Brilliant for a nickname change", () => {
    expect(renameCost).toBe(50);
    expect(renameBalanceError(49)).not.toBeNull();
    expect(renameBalanceError(50)).toBeNull();
  });
  it("requires a different player at the same level and opposite side", () => {
    const a = { id: "a", level: 3, side: "insan" };
    expect(canSwapSide(a, { id: "b", level: 3, side: "vampir" })).toBe(true);
    expect(canSwapSide(a, { id: "b", level: 4, side: "vampir" })).toBe(false);
    expect(canSwapSide(a, { id: "b", level: 3, side: "insan" })).toBe(false);
    expect(canSwapSide(a, { ...a, side: "vampir" })).toBe(false);
  });
});