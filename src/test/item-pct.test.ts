import { describe, expect, it } from "vitest";
import { applyTacticalPercent, bonusHealthOf, equippedPct, statPctOf, totalStats, type OwnedItem } from "@/lib/items-data";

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

describe("combat item bonuses", () => {
  it("raises the total tactical stat by the equipped percent", () => {
    expect(applyTacticalPercent(1000, 60)).toBe(1600);
    expect(applyTacticalPercent(241, 21)).toBe(292);
  });
  it("applies percent after summing profile and equipped flat stats", () => {
    const base = { damage_min: 10, damage_max: 20, hp: 100, defense: 5, crit: 900, anti_crit: 0, dodge: 0, anti_dodge: 0 };
    const items = [owned({ crit: 100, pct: { crit: 60 } })];
    expect(totalStats(base, items).crit).toBe(1600);
  });
  it("adds rolled bonus health without giving it a tactical percent", () => {
    const base = { damage_min: 0, damage_max: 0, hp: 50, defense: 0, crit: 0, anti_crit: 0, dodge: 0, anti_dodge: 0 };
    const items = [owned({ hp: 50, bonus_health: 25 })];
    expect(bonusHealthOf(items[0]?.stats ?? null)).toBe(25);
    expect(totalStats(base, items).hp).toBe(125);
  });
});
