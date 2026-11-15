export const DEFAULT_BAG_CAPACITY = 24;
export const BAG_DURATION_DAYS = 30;
export const bagPlans = [
  { capacity: 34, amount: 50000, currency: "gold", label: "Qızıl" },
  { capacity: 50, amount: 100000, currency: "gold", label: "Qızıl" },
  { capacity: 150, amount: 100, currency: "brilliant", label: "Brilliant" },
  { capacity: 200, amount: 150, currency: "brilliant", label: "Brilliant" },
] as const;
export type BagStatus = { capacity: number; count: number; expires_at: string | null; server_now: number };
export function activeBagCapacity(status: BagStatus, now: number) {
  return status.expires_at && Date.parse(status.expires_at) > now ? status.capacity : DEFAULT_BAG_CAPACITY;
}