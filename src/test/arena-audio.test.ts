import { describe, expect, it } from "vitest";
import { ArenaSoundCursor } from "@/lib/arena-audio";
import { createArena, simulate, type CardId } from "@/lib/arena-sim";

describe("Arena presentation sounds", () => {
  it.each(["knight", "archer", "skeleton", "vampire", "golem"] as const)("sounds each %s deployment once without changing combat", (card: CardId) => {
    const cursor = new ArenaSoundCursor();
    cursor.read(simulate([], 9));
    const state = simulate([{ id: 1, side: 0, card, lane: 0, at: 1000 }], 10);
    const copy = structuredClone(state);
    expect(cursor.read(state)).toContainEqual({ kind: "spawn", card });
    expect(cursor.read(state)).toEqual([]);
    expect(state).toEqual(copy);
  });
  it("keeps fighter attacks and deaths distinct and ignores damage-number duplicates", () => {
    const cursor = new ArenaSoundCursor(), state = createArena();
    cursor.read(state); state.tick = 1; state.fxId = 3;
    state.fx = ["slash", "die", "num"].map((kind, i) => ({ id: i + 1, kind: kind as "slash" | "die" | "num", card: "knight", side: 0, x: 0, y: 0, tx: 0, ty: 0, n: 1, tick: 1 }));
    expect(cursor.read(state)).toEqual([{ kind: "attack", card: "knight" }, { kind: "death", card: "knight" }]);
    expect(cursor.read(state)).toEqual([]);
  });
  it("sounds a fireball landing and a destroyed castle once", () => {
    const cursor = new ArenaSoundCursor(), state = createArena();
    cursor.read(state); state.tick = 1;
    const castle = state.buildings[0];
    if (!castle) throw new Error("Missing castle");
    castle.hp = 0; state.blasts = [{ id: 10, side: 0, x: 0, y: 0, tick: 1 }];
    expect(cursor.read(state)).toEqual([{ kind: "collapse", card: null }, { kind: "blast", card: "fireball" }]);
    expect(cursor.read(state)).toEqual([]);
  });
  it("does not replay old sounds when joining late or catching up after a hidden tab", () => {
    const cursor = new ArenaSoundCursor();
    const state = simulate([{ id: 1, side: 0, card: "golem", lane: 0, at: 1000 }], 300);
    expect(cursor.read(state)).toEqual([]);
    expect(cursor.read(simulate([{ id: 1, side: 0, card: "golem", lane: 0, at: 1000 }], 600, state))).toEqual([]);
  });
});