import { describe, expect, it } from "vitest";
import { enhancedStat, canEnhance, occupiedSlots, canDrink, applyPotions, potionDurationMs, timedPotionStats, matchesPotionShop, forgeSuccessChance, boostedExp } from "@/lib/consumable-rules";
describe("consumable rules", () => {
  it.each(["Ag Almaz", "Ağ Almaz", "Qara Almaz", "Sari Almaz", "Sarı Almaz"])("guarantees first enhancement for %s", name => expect(forgeSuccessChance(name, 50, 0)).toBe(100));
  it.each(["Ag Almaz", "Ağ Almaz", "Qara Almaz", "Sari Almaz", "Sarı Almaz"])("guarantees second enhancement for %s", name => expect(forgeSuccessChance(name, 50, 1)).toBe(100));
  it("uses the configured chance from the third enhancement onward", () => { expect(forgeSuccessChance("Qara Almaz", 50, 2)).toBe(50); expect(forgeSuccessChance("Ag Almaz", 60, 3)).toBe(60); });
  it.each(["Yaşıl Almaz", "Göy Almaz"])("preserves guaranteed chance at every step for %s", name => { for (const step of [0, 1, 2, 10]) expect(forgeSuccessChance(name, 100, step)).toBe(100); });
  it("restarts guaranteed enhancement after a reset to zero", () => expect(forgeSuccessChance("Qara Almaz", 50, 0)).toBe(100));
  it("excludes battle healing potions from all timed shop lists", () => { expect(matchesPotionShop("heal")).toBe(false); expect(matchesPotionShop("heal", "hp")).toBe(false); expect(timedPotionStats).toEqual(["damage", "defense", "hp", "exp"]); });
  it("battle healing category contains healing potions only", () => { expect(matchesPotionShop("heal", "heal")).toBe(true); expect(matchesPotionShop("hp", "heal")).toBe(false); });
  it("keeps timed health potions separate", () => { expect(matchesPotionShop("hp", "hp")).toBe(true); expect(matchesPotionShop("defense", "hp")).toBe(false); });
  it("lasts exactly three hours", () => expect(potionDurationMs).toBe(10800000));
  it("counts stones but not potions in the 24 slots", () => expect(occupiedSlots(23, 1, 100)).toBe(24));
  it("caps enhancement at 120 percent", () => { expect(canEnhance(110, 10)).toBe(true); expect(canEnhance(120, 5)).toBe(false); });
  it("raises mob experience by the active experience potion", () => { expect(boostedExp(16, 0)).toBe(16); expect(boostedExp(16, 50)).toBe(24); expect(boostedExp(32, 20)).toBe(38); });
  it("lists experience among timed shop potions", () => { expect(timedPotionStats).toContain("exp"); expect(matchesPotionShop("exp", "exp")).toBe(true); expect(matchesPotionShop("exp", "heal")).toBe(false); });
  it("blocks another experience potion until its three hours expire", () => {
    const experience = [{ stat: "exp", name: "Təcrübə məcunu", boost_pct: 50, expires_at: new Date(potionDurationMs).toISOString() }];
    expect(canDrink("exp", experience, 10799999)).toBe(false);
    expect(canDrink("exp", experience, 10800000)).toBe(true);
  });
  it("allows experience alongside all three combat potion types", () => {
    const combat = ["damage", "defense", "hp"].map(stat => ({ stat, name: stat, boost_pct: 20, expires_at: new Date(potionDurationMs).toISOString() }));
    expect(canDrink("exp", combat, 0)).toBe(true);
  });
  it("leaves zero base parameters zero", () => expect(enhancedStat(0, 120)).toBe(0));
  it("raises nonzero parameters", () => expect(enhancedStat(100, 10)).toBe(110));
  it("applies each stone to the current live stat", () => expect(enhancedStat(1000, 20, [10, 10])).toBe(1210));
  it("grows the live stat with no result ceiling", () => { expect(enhancedStat(2600, 120, Array(12).fill(10))).toBe(8163); expect(enhancedStat(2600, 120, Array(24).fill(5))).toBe(8386); expect(enhancedStat(1000, 50, [10, 10, 10, 10, 10])).toBe(1610); });
  it("keeps legacy items unchanged until their next enhancement", () => expect(enhancedStat(1000, 20, [20])).toBe(1200));
  const expires = new Date(10800000).toISOString();
  const effects = [{ stat: "damage", name: "Zərbə", boost_pct: 20, expires_at: expires }];
  it("blocks another potion of the same type before expiry", () => expect(canDrink("damage", effects, 10799999)).toBe(false));
  it("allows different types together", () => { expect(canDrink("defense", effects, 0)).toBe(true); expect(canDrink("hp", effects, 0)).toBe(true); });
  it("raises only maximum damage while the damage potion is active", () => { const base = { damage_min: 100, damage_max: 200, hp: 50, defense: 3 }; expect(applyPotions(base, effects, 0)).toEqual({ ...base, damage_max: 240 }); });
  it("removes boost exactly at expiry", () => { const base = { damage_min: 100, damage_max: 200, hp: 50, defense: 3, crit: 20, anti_crit: 20, dodge: 20, anti_dodge: 20 }; expect(applyPotions(base, effects, 10799999)).toEqual({ ...base, damage_max: 240 }); expect(applyPotions(base, effects, 10800000)).toEqual(base); });
});