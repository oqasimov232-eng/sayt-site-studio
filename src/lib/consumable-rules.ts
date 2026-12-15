export const potionDurationMs = 3 * 60 * 60 * 1000;
export const maxEnhancement = 120;
export type PotionStat = "damage" | "defense" | "hp" | "heal" | "exp";
export const potionLabels: Record<PotionStat, string> = { damage: "Zərbə", defense: "Müdafiə", hp: "Can", heal: "Döyüş can məcunu", exp: "Təcrübə" };
export function boostedExp(base: number, pct: number) { return Math.round(base * (100 + pct) / 100); }
function validEnhancementSteps(value: unknown): value is number[] { return Array.isArray(value) && value.every(step => typeof step === "number" && Number.isInteger(step) && step >= 0 && step <= maxEnhancement); }
export function enhancedStat(base: number, pct: number, steps?: unknown) {
  if (base === 0) return 0;
  if (validEnhancementSteps(steps) && steps.length) { const live = steps.reduce((value, step) => Math.round(value * (100 + step) / 100), base); return base > 0 ? Math.min(live, Math.round(base * (100 + maxEnhancement) / 100)) : live; }
  return Math.round(base * (100 + pct) / 100);
}
export function enhancementSteps(pct: number, steps?: unknown) { return validEnhancementSteps(steps) && steps.length ? [...steps] : pct > 0 ? [pct] : []; }
export function canEnhance(current: number, added: number) { return added > 0 && current + added <= maxEnhancement; }
export function forgeTransferPct(pct: number) { return Number.isInteger(pct) && pct >= 1 && pct <= 120 ? Math.floor(pct * 2 / 5) : 0; }
export function forgeSuccessChance(name: string, standardChance: number, enhancementCount: number) {
  if (!["ag almaz", "ağ almaz", "sari almaz", "sarı almaz", "qara almaz"].includes(name.trim().toLowerCase())) return standardChance;
  return enhancementCount <= 1 ? 100 : standardChance;
}
export function occupiedSlots(items: number, stones: number, _potions = 0) { return items + stones; }
export type PotionEffect = { stat: string; name: string; boost_pct: number; expires_at: string };
export function activeEffects(effects: PotionEffect[], now: number) { return effects.filter(e => Date.parse(e.expires_at) > now); }
export function canDrink(stat: string, effects: PotionEffect[], now: number) { return !activeEffects(effects, now).some(e => e.stat === stat); }
export function applyPotions<T extends { damage_min: number; damage_max: number; hp: number; defense: number }>(base: T, effects: PotionEffect[], now: number): T {
  const out = { ...base };
  for (const e of activeEffects(effects, now)) {
    if (e.stat === "damage") out.damage_max = enhancedStat(base.damage_max, e.boost_pct);
    if (e.stat === "hp") out.hp = enhancedStat(base.hp, e.boost_pct);
    if (e.stat === "defense") out.defense = enhancedStat(base.defense, e.boost_pct);
  }
  return out;
}
export const timedPotionStats = ["damage", "defense", "hp", "exp"] as const;
export function matchesPotionShop(stat: string | null, selected?: PotionStat) {
  return selected === "heal" ? stat === "heal" : stat !== "heal" && (!selected || stat === selected);
}
