import { describe, expect, it } from "vitest";
import { enemyHonors, enemyHonorDay } from "@/lib/enemy-honors";
describe("enemy honors", () => {
  it("decorates exactly the first three real leaders in database order", () => {
    expect([...enemyHonors([{ id: "a", value: 12 }, { id: "b", value: 8 }, { id: "c", value: 8 }, { id: "d", value: 7 }])]).toEqual([["a", 1], ["b", 2], ["c", 3]]);
  });
  it("does not give zero-win players an honor", () => {
    expect([...enemyHonors([{ id: "a", value: 1 }, { id: "b", value: 0 }])]).toEqual([["a", 1]]);
  });
  it("starts a new day at Baku midnight", () => {
    expect(enemyHonorDay(new Date("2026-12-02T19:59:59Z"))).toBe("2026-12-02");
    expect(enemyHonorDay(new Date("2026-12-02T20:00:00Z"))).toBe("2026-12-03");
  });
});