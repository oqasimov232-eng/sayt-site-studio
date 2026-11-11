export const ONLINE_WINDOW_MS = 600000;
export function playerIsOnline(lastSeen: string | null, now: number) {
  return !!lastSeen && now - Date.parse(lastSeen) < ONLINE_WINDOW_MS;
}
export function bakuClock(now: number) {
  return new Intl.DateTimeFormat("az-AZ", { timeZone: "Asia/Baku", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
}
export function bakuDate(now: number) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baku", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const part = (type: string) => parts.find(p => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}