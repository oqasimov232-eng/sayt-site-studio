export const CHEST_TAPS = 3;
/** Each tap shakes the chest; only the last one opens it. */
export function chestTap(taps: number) { const next = Math.min(CHEST_TAPS, taps + 1); return { taps: next, open: next === CHEST_TAPS && taps < CHEST_TAPS }; }
/** Box actions answer "<reward> çantanıza göndərildi." */
export function chestReward(message: string | null | undefined) { return (message ?? "").replace(/ çantanıza göndərildi\.?$/, "").trim(); }
/** Royal Castle's last box differs from Dragon Castle's: stones only. */
export const arenaBoxContents = ["Səviyyənizə uyğun zəif əşya.", "Səviyyənizə uyğun əşya.", "Səviyyənizə uyğun əşya.", "Səviyyənizə uyğun əşya.", "Yaşıl Almaz, Qara Almaz və ya Göy Almaz."] as const;
