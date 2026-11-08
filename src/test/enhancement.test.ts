import { describe, it, expect } from "vitest";
import { ownedStat, type OwnedItem } from "@/lib/items-data";
describe("forge item statistics", () => {
  const item = { stats: { damage_min: 100, damage_max: 200, hp: 50, defense: 0, crit: 20, anti_crit: 30, dodge: 40, anti_dodge: 50 }, enhancement_pct: 10, item: {} } as unknown as OwnedItem;
  it("enhances minimum and maximum damage", () => { expect(ownedStat(item, "damage_min")).toBe(110); expect(ownedStat(item, "damage_max")).toBe(220); });
  it("enhances health", () => expect(ownedStat(item, "hp")).toBe(55));
  it("does not create defense from zero", () => expect(ownedStat(item, "defense")).toBe(0));
  it("never enhances crit", () => expect(ownedStat(item, "crit")).toBe(20));
  it("never enhances anti crit", () => expect(ownedStat(item, "anti_crit")).toBe(30));
  it("never enhances dodge", () => expect(ownedStat(item, "dodge")).toBe(40));
  it("never enhances anti dodge", () => expect(ownedStat(item, "anti_dodge")).toBe(50));
});