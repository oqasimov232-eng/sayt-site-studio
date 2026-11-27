import { describe, expect, it, vi } from "vitest";
import { advanceCastleFromResult } from "@/lib/castle-result-navigation";

describe("confirmed movement from castle results", () => {
  for (const [direction, coordinate] of [["forward", 237], ["back", 235]] as const) {
    it(`${direction} moves from 236 and confirms the encounter before opening the castle`, async () => {
      const state = { coordinate, previous: 236, mob: "next-mob", battle: null };
      const action = vi.fn().mockResolvedValue(state);
      const order: string[] = [];
      let confirmed: unknown;
      await advanceCastleFromResult(direction, action,
        (result) => { confirmed = result; order.push("confirmed"); },
        async (battle) => { expect(battle).toBeNull(); expect(confirmed).toEqual(state); order.push("opened"); },
      );
      expect(action).toHaveBeenCalledExactlyOnceWith(direction);
      expect(order).toEqual(["confirmed", "opened"]);
    });
  }
  it("does not change coordinates or navigate when movement is rejected", async () => {
    const confirm = vi.fn(); const open = vi.fn();
    await expect(advanceCastleFromResult("back", async () => { throw new Error("blocked"); }, confirm, open)).rejects.toThrow("blocked");
    expect(confirm).not.toHaveBeenCalled(); expect(open).not.toHaveBeenCalled();
  });
  it("opens a server-confirmed active battle rather than bypassing it", async () => {
    const open = vi.fn().mockResolvedValue(undefined);
    await advanceCastleFromResult("forward", async () => ({ coordinate: 236, previous: null, mob: null, battle: "active-battle" }), vi.fn(), open);
    expect(open).toHaveBeenCalledExactlyOnceWith("active-battle");
  });
});