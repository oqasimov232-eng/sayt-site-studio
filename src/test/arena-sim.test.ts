import { describe, expect, it } from "vitest";
import { dropSpot, manaAt, simulate, sortDeploys, type Deploy } from "@/lib/arena-sim";

describe("Royal Castle arena", () => {
  it("starts with 5 energy, gains 1 every 2.8s, doubles in the last minute and caps at 10", () => {
    expect(manaAt([], 0)).toBe(5000);
    expect(manaAt([], 2800)).toBeCloseTo(6000);
    expect(manaAt([], 60000)).toBe(10000);
    expect(manaAt([{ spent: 0, card: "golem" }], 2800)).toBeCloseTo(1000);
    expect(manaAt([{ spent: 120000, card: "golem" }], 121400)).toBeCloseTo(6000);
  });
  it("ends in a draw when nobody plays and the three minutes run out", () => {
    const end = simulate([], 5000);
    expect(end.tick).toBe(1800);
    expect(end.winner).toBe(2);
  });
  it("gives the win to the side that destroys the king's castle", () => {
    const deploys: Deploy[] = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, side: 0 as const, card: "golem" as const, lane: 0 as const, at: 1000 + i * 9000 }));
    const end = simulate(sortDeploys(deploys), 1800);
    expect(end.winner).toBe(0);
    expect(end.buildings.find((b) => b.side === 1 && b.kind === "king")?.hp).toBe(0);
  });
  it("replays identically when a card arrives late", () => {
    const first: Deploy[] = [{ id: 1, side: 0, card: "knight", lane: 0, at: 1000 }, { id: 3, side: 0, card: "archer", lane: 1, at: 9000 }];
    const late: Deploy = { id: 2, side: 1, card: "vampire", lane: 0, at: 4000 };
    const partial = simulate(sortDeploys(first), 100);
    const resumed = simulate(sortDeploys([...first, late]), 400, partial);
    expect(resumed).toEqual(simulate(sortDeploys([...first, late]), 400));
  });
  it("lets a fighter be dropped only on the owner's half, and the fireball anywhere", () => {
    expect(dropSpot(0, "knight", 500, 930)).toEqual({ x: 500, y: 930, lane: 1 });
    expect(dropSpot(0, "knight", 300, 400)).toBeNull();
    expect(dropSpot(1, "knight", 300, 400)).toEqual({ x: 300, y: 400, lane: 0 });
    expect(dropSpot(1, "knight", 300, 700)).toBeNull();
    expect(dropSpot(0, "fireball", 300, 200)).toEqual({ x: 300, y: 200, lane: 0 });
  });
  it("starts a dropped fighter from the chosen point", () => {
    const s = simulate([{ id: 1, side: 0, card: "knight", lane: 1, at: 1000, x: 500, y: 930 }], 10);
    const u = s.units[0]!;
    expect(u.lane).toBe(1);
    expect(Math.abs(u.x - 500)).toBeLessThan(5);
    expect(Math.abs(u.y - 930)).toBeLessThan(5);
  });
});

describe("Royal Castle tournament", () => {
  it("keeps a decided result and always names a winner for an exact draw", async () => {
    const { arenaTourWinner } = await import("@/lib/arena-sim");
    expect(arenaTourWinner(0, "00000001-0000-4000-8000-000000000000")).toBe(0);
    expect(arenaTourWinner(1, "00000000-0000-4000-8000-000000000000")).toBe(1);
    expect(arenaTourWinner(2, "00000000-0000-4000-8000-000000000000")).toBe(0);
    expect(arenaTourWinner(2, "00000001-0000-4000-8000-000000000000")).toBe(1);
  });
});
