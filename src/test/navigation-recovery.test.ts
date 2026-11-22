import { describe, expect, it } from "vitest";
import { claimRecovery, navigationFailure } from "../lib/navigation-recovery";

describe("bounded navigation recovery", () => {
  it("recognizes temporary network and obsolete chunk failures only", () => {
    expect(navigationFailure(new TypeError("Failed to fetch"))).toBe("network");
    expect(navigationFailure(new Error("Failed to fetch dynamically imported module"))).toBe("chunk");
    expect(navigationFailure(new Error("İcazəniz yoxdur"))).toBeNull();
    expect(navigationFailure(new Error("Insufficient gold"))).toBeNull();
  });
  it("does not create a reload loop", () => {
    const values = new Map<string, string>();
    const storage = { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => { values.set(k, v); } };
    expect(claimRecovery(storage, "/search", 1000)).toBe(true);
    expect(claimRecovery(storage, "/search", 1001)).toBe(false);
    expect(claimRecovery(storage, "/search", 61_000)).toBe(true);
  });
});