import { z } from "zod";

export const banDurations = [
  { seconds: 3600, label: "1 saat" },
  { seconds: 10800, label: "3 saat" },
  { seconds: 86400, label: "1 gün" },
  { seconds: 259200, label: "3 gün" },
  { seconds: 604800, label: "1 həftə" },
] as const;
export const communicationBanSchema = z.object({
  player: z.string().uuid(),
  scope: z.enum(["chat", "mail", "both"]),
  seconds: z.union([z.literal(3600), z.literal(10800), z.literal(86400), z.literal(259200), z.literal(604800)]),
  reason: z.string().trim().min(1, "Banın səbəbini yazın").max(500),
});
export const banScopeLabel = (scope: string) => scope === "both" ? "Çat və şəxsi mesaj" : scope === "mail" ? "Şəxsi mesaj" : "Çat";
export const banDurationLabel = (seconds: number) => banDurations.find(d => d.seconds === seconds)?.label ?? "1 saat";

// Keep completed penalties visible, but omit penalties cancelled before expiry.
export const isProfileViolation = (ban: { revoked_at: string | null; until_at: string }) =>
  ban.revoked_at === null || Date.parse(ban.revoked_at) >= Date.parse(ban.until_at);