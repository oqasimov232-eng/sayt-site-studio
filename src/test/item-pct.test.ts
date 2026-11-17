import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { equippedPct, statPctOf, type OwnedItem } from "@/lib/items-data";

const owned = (stats: Record<string, unknown> | null): OwnedItem =>
  ({ id: "x", equipped: true, price_paid: 0, rarity: "blue", stats, item: {} }) as unknown as OwnedItem;

describe("statPctOf", () => {
  it("reads the rolled percent stored under stats.pct", () => {
    expect(statPctOf({ crit: 12, pct: { crit: 8 } }, "crit")).toBe(8);
  });
  it("returns 0 when the param has no rolled percent", () => {
    expect(statPctOf({ crit: 12, pct: { dodge: 5 } }, "crit")).toBe(0);
    expect(statPctOf(null, "crit")).toBe(0);
  });
});

describe("equippedPct", () => {
  it("sums positive percents across equipped items", () => {
    const items = [owned({ pct: { crit: 5 } }), owned({ pct: { crit: 5, dodge: 16 } }), owned({ pct: { crit: 5 } }), owned({ pct: { crit: 5 } })];
    const pct = equippedPct(items);
    expect(pct.crit).toBe(20);
    expect(pct.dodge).toBe(16);
    expect(pct.anti_crit).toBe(0);
    expect(pct.anti_dodge).toBe(0);
  });
  it("ignores negative variance percents", () => {
    const pct = equippedPct([owned({ pct: { crit: -7, anti_crit: 10 } })]);
    expect(pct.crit).toBe(0);
    expect(pct.anti_crit).toBe(10);
  });
  it("returns zeros when nothing is equipped", () => {
    expect(equippedPct([])).toEqual({ crit: 0, anti_crit: 0, dodge: 0, anti_dodge: 0 });
  });
});

describe("item page percent display", () => {
  const src = readFileSync("src/routes/_authenticated/item.$id.tsx", "utf8");
  it("always renders the tactical percent, even when it is 0%", () => {
    expect(src).not.toMatch(/pct\(k\) > 0 &&/);
    expect(src).toContain("({Math.max(0, pct(k))}%)");
  });
  it("never renders a negative percent", () => {
    expect(src).toContain("Math.max(0, pct(k))");
  });
});
