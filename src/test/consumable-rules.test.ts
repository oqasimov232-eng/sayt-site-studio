import { describe, expect, it } from "vitest";
import { enhancedStat, canEnhance, occupiedSlots, canDrink, applyPotions, potionDurationMs, timedPotionStats, matchesPotionShop } from "@/lib/consumable-rules";
describe("consumable rules", () => {
  it("excludes battle healing potions from all timed shop lists", () => { expect(matchesPotionShop("heal")).toBe(false); expect(matchesPotionShop("heal", "hp")).toBe(false); expect(timedPotionStats).toEqual(["damage", "defense", "hp"]); });
  it("battle healing category contains healing potions only", () => { expect(matchesPotionShop("heal", "heal")).toBe(true); expect(matchesPotionShop("hp", "heal")).toBe(false); });
  it("keeps timed health potions separate", () => { expect(matchesPotionShop("hp", "hp")).toBe(true); expect(matchesPotionShop("defense", "hp")).toBe(false); });
  it("lasts exactly three hours", () => expect(potionDurationMs).toBe(10800000));
  it("counts stones but not potions in the 24 slots", () => expect(occupiedSlots(23, 1, 100)).toBe(24));
  it("caps enhancement at 120 percent", () => { expect(canEnhance(110, 10)).toBe(true); expect(canEnhance(120, 5)).toBe(false); });
  it("leaves zero base parameters zero", () => expect(enhancedStat(0, 120)).toBe(0));
  it("raises nonzero parameters", () => expect(enhancedStat(100, 10)).toBe(110));
  const expires = new Date(10800000).toISOString();
  const effects = [{ stat: "damage", name: "Zərbə", boost_pct: 20, expires_at: expires }];
  it("blocks another potion of the same type before expiry", () => expect(canDrink("damage", effects, 10799999)).toBe(false));
  it("allows different types together", () => { expect(canDrink("defense", effects, 0)).toBe(true); expect(canDrink("hp", effects, 0)).toBe(true); });
  it("removes boost exactly at expiry", () => { const base = { damage_min: 100, damage_max: 200, hp: 50, defense: 3, crit: 20, anti_crit: 20, dodge: 20, anti_dodge: 20 }; expect(applyPotions(base, effects, 10799999).damage_min).toBe(120); expect(applyPotions(base, effects, 10800000)).toEqual(base); });
});