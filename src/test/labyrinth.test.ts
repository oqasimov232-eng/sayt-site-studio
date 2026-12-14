import { describe, expect, it } from "vitest";
import { generateLabyrinth, labyrinthTrail, labDecorPosition, labDecorSolid, labyrinthDistances, LAB_GATE, LAB_OPEN, LAB_WALL } from "@/lib/labyrinth";

describe("labyrinth", () => {
  const lab = generateLabyrinth();
  const dist = labyrinthDistances(lab.grid, lab.size, lab.start);

  it("marks only walked cells and restores their shadow without marking nearby paths", () => {
    const grid = new Uint8Array([LAB_WALL, LAB_OPEN, LAB_OPEN, LAB_GATE, LAB_OPEN]);
    expect(Array.from(labyrinthTrail(grid, [1, 3, 1, -1, 5, 0, 1.5]))).toEqual([0, 1, 0, 1, 0]);
  });

  it("is the same world every time", () => {
    expect(Array.from(generateLabyrinth().grid)).toEqual(Array.from(lab.grid));
  });

  it("is closed by forest on every edge", () => {
    for (let i = 0; i < lab.size; i++) {
      expect(lab.grid[i]).toBe(LAB_WALL);
      expect(lab.grid[(lab.size - 1) * lab.size + i]).toBe(LAB_WALL);
      expect(lab.grid[i * lab.size]).toBe(LAB_WALL);
      expect(lab.grid[i * lab.size + lab.size - 1]).toBe(LAB_WALL);
    }
  });

  it("lets the player reach every path, chest and the exit", () => {
    lab.grid.forEach((cell, i) => { if (cell !== LAB_WALL) expect(dist[i]).toBeGreaterThanOrEqual(0); });
    expect(lab.chests.length).toBeGreaterThanOrEqual(10);
    for (const chest of lab.chests) expect(lab.grid[chest]).toBe(LAB_OPEN);
    expect(lab.chests).not.toContain(lab.exit);
    expect(dist[lab.exit]).toBeGreaterThan(80);
  });

  it("has gates only in doorways", () => {
    expect(lab.gates.length).toBeGreaterThanOrEqual(30);
    for (const gate of lab.gates) expect(lab.grid[gate]).toBe(LAB_GATE);
  });

  it("scatters decorations only on free path cells", () => {
    expect(lab.decor.length).toBeGreaterThanOrEqual(100);
    for (const { cell, kind } of lab.decor) {
      expect(lab.grid[cell]).toBe(LAB_OPEN);
      expect(lab.chests).not.toContain(cell);
      expect(cell).not.toBe(lab.exit);
      expect(kind).toBeGreaterThanOrEqual(0);
      expect(kind).toBeLessThan(5);
    }
  });

  it("never lets an obstacle cut off a path, chest, creature or the exit", () => {
    const blocked = lab.grid.slice();
    const solid = lab.decor.filter(item => labDecorSolid(item.kind));
    expect(solid.length).toBeGreaterThanOrEqual(10);
    for (const item of solid) blocked[item.cell] = LAB_WALL;
    const around = labyrinthDistances(blocked, lab.size, lab.start);
    blocked.forEach((cell, i) => { if (cell !== LAB_WALL) expect(around[i]).toBeGreaterThanOrEqual(0); });
    for (const chest of lab.chests) expect(around[chest]).toBeGreaterThan(0);
    for (const mob of lab.mobs) expect(around[mob.cell]).toBeGreaterThan(0);
    expect(around[lab.exit]).toBeGreaterThan(0);
  });

  it("places skulls and skeletons at the edge with a free central passage", () => {
    const items = lab.decor.filter(item => labDecorSolid(item.kind));
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      const pos = labDecorPosition(lab, item);
      const cx = item.cell % lab.size + 0.5, cy = Math.floor(item.cell / lab.size) + 0.5;
      expect(Math.hypot(pos.x - cx, pos.y - cy)).toBeCloseTo(0.34);
      expect(Math.floor(pos.x)).toBe(item.cell % lab.size);
      expect(Math.floor(pos.y)).toBe(Math.floor(item.cell / lab.size));
      expect(lab.grid[item.cell]).toBe(LAB_OPEN);
    }
  });

  it("hangs torches on real walls and keeps creatures away from the entrance", () => {
    const steps = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
    expect(lab.torches.length).toBeGreaterThanOrEqual(60);
    for (const { cell, side } of lab.torches) {
      const step = steps[side] ?? steps[0];
      expect(lab.grid[cell]).toBe(LAB_OPEN);
      expect(lab.grid[cell + step[1] * lab.size + step[0]]).toBe(LAB_WALL);
    }
    expect(lab.mobs.length).toBeGreaterThanOrEqual(15);
    for (const { cell, kind } of lab.mobs) {
      expect(lab.grid[cell]).toBe(LAB_OPEN);
      expect(dist[cell]).toBeGreaterThan(12);
      expect(kind).toBeGreaterThanOrEqual(0);
      expect(kind).toBeLessThan(3);
    }
  });
});
