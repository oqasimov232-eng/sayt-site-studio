import { levelStepExp } from "@/lib/level";

/** Order matches the server's ornament numbers 1–5. */
export const yolkaOrnaments = ["Qırmızı Şar", "Qızıl Zəng", "Bayram Şirniyyatı", "Qar Dənəsi", "Sehrli Ulduz"] as const;
export const YOLKA_DROP_PERCENT = 20;
export const YOLKA_END_TEXT = "31 dekabr saat 23:59";
/** 10% of the experience needed for the player's current level. */
export const yolkaExpBonus = (level: number) => Math.floor(levelStepExp(level) / 10);
export type YolkaPrize = { vipDays: number; gold: number; stone: string | null; stones: number };
export function yolkaPrize(place: number): YolkaPrize | null {
  if (!Number.isInteger(place) || place < 1 || place > 10) return null;
  if (place === 1) return { vipDays: 7, gold: 10_000_000, stone: null, stones: 0 };
  if (place === 2) return { vipDays: 0, gold: 2_000_000, stone: "Yaşıl Almaz", stones: 3 };
  if (place === 3) return { vipDays: 0, gold: 2_000_000, stone: "Qara Almaz", stones: 3 };
  if (place === 4) return { vipDays: 0, gold: 2_000_000, stone: null, stones: 0 };
  return { vipDays: 0, gold: 0, stone: null, stones: 0 };
}
export const yolkaPrizeLines: [string, string][] = [
  ["1-ci yer", "1 həftəlik VIP + 10 000 000 Qızıl + səviyyənin 10% Təcrübəsi"],
  ["2-ci yer", "3 Yaşıl Almaz + 2 000 000 Qızıl + səviyyənin 10% Təcrübəsi"],
  ["3-cü yer", "3 Qara Almaz + 2 000 000 Qızıl + səviyyənin 10% Təcrübəsi"],
  ["4-cü yer", "2 000 000 Qızıl + səviyyənin 10% Təcrübəsi"],
  ["5–10-cu yerlər", "səviyyənin 10% Təcrübəsi"],
];
