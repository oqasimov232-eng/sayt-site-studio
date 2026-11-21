export const rankingKinds = ["wins", "rank", "gold", "enemies", "mobs", "active", "brilliant"] as const;
export type RankingKind = typeof rankingKinds[number];
export const rankings: Record<RankingKind, { label: string; title: string; limit: number }> = {
  wins: { label: "Ümumi Reyting", title: "Ümumi Reyting", limit: 30 },
  rank: { label: "Rangda Liderler", title: "Rang -da liderler", limit: 20 },
  gold: { label: "Qızılda Liderler", title: "Qızılda -da liderler", limit: 20 },
  enemies: { label: "Ən çox düşmən öldürənlər", title: "Ən çox düşmən öldürənlər", limit: 20 },
  mobs: { label: "En çox mob öldürenler", title: "Gün erzinde en çox mob öldürenler", limit: 20 },
  active: { label: "En çox aktiv olanlar", title: "Aktiv vaxt üzre istifadeçiler (günlük)", limit: 20 },
  brilliant: { label: "En çox brilliantı olanlar", title: "Brilliant -da liderler", limit: 20 },
};
export function activityTime(seconds: number) {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  const days = Math.floor(minutes / 1440), hours = Math.floor(minutes % 1440 / 60), rest = minutes % 60;
  return [days ? `${days} gün.` : "", hours ? `${hours} saat.` : "", rest || (!days && !hours) ? `${rest} deq.` : ""].filter(Boolean).join(" ");
}
export function rankingValue(kind: RankingKind, value: number) {
  if (kind === "wins") return "";
  if (kind === "active") return activityTime(value);
  if (kind === "gold") return `${String(value).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} Qızıl`;
  return `${value} ${kind === "rank" ? "rang" : kind === "mobs" ? "Mob" : kind === "enemies" ? "Qələbə" : "Brilliant"}`;
}