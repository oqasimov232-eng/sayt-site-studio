export const messageColors = [
  { value: "normal", label: "Adi" },
  { value: "red", label: "Qırmızı" },
  { value: "green", label: "Yaşıl" },
  { value: "blue", label: "Göy" },
  { value: "orange", label: "Narıncı" },
] as const;
export type MessageColor = typeof messageColors[number]["value"];
export function isVip(until?: string | null, now = Date.now()) {
  return !!until && Date.parse(until) > now;
}
export function canUseMessageColor(color: string, until?: string | null, now = Date.now()) {
  return messageColors.some(c => c.value === color) && (color === "normal" || isVip(until, now));
}
export function messageColorClass(color?: string | null) {
  return messageColors.some(c => c.value === color) ? `message-color-${color}` : "message-color-normal";
}
// Brilliant price of a VIP period; the database function charges the same amounts.
export const vipPrice = (days: number) => days === 1 ? 150 : 1200;
