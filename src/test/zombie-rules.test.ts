import { describe, it, expect } from "vitest";
import { zombieBoxes, zombieCanBuy, zombieSeconds, ZOMBIE_JOIN_SECONDS, ZOMBIE_HIT_SECONDS, ZOMBIE_WIN_POINTS } from "@/lib/zombie-rules";
describe("Zombie Castle rules", () => {
  it("allows 180 seconds for joining", () => expect(ZOMBIE_JOIN_SECONDS).toBe(180));
  it("allows 180 seconds for each hit", () => expect(ZOMBIE_HIT_SECONDS).toBe(180));
  it("awards 130 points per win", () => expect(ZOMBIE_WIN_POINTS).toBe(130));
  it("requires 3000 points for an item", () => expect(zombieBoxes[0]).toMatchObject({ cost: 3000, kind: "item" }));
  it("requires 5000 for one 10% potion", () => expect(zombieBoxes[1]).toMatchObject({ cost: 5000, kind: "potion", percent: 10 }));
  it("requires 10000 for one 20% potion", () => expect(zombieBoxes[2]).toMatchObject({ cost: 10000, kind: "potion", percent: 20 }));
  it("requires 50000 for one 30% potion", () => expect(zombieBoxes[3]).toMatchObject({ cost: 50000, kind: "potion", percent: 30 }));
  it("requires 70000 for black diamond", () => expect(zombieBoxes[4]).toMatchObject({ cost: 70000, kind: "black-stone" }));
  it("rejects insufficient points", () => { expect(zombieCanBuy(2999, 1)).toBe(false); expect(zombieCanBuy(3000, 1)).toBe(true); });
  it("does not display negative countdowns", () => expect(zombieSeconds("2026-11-11T11:00:00Z", Date.parse("2026-11-11T11:01:00Z"))).toBe(0));
});