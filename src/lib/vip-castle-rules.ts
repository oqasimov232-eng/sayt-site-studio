export const VIP_CASTLE_HOURS = 10;
export const VIP_CASTLE_COOLDOWN_HOURS = 24;
export const vipCastleReward = { mobs: 500, wins: 450, exp: 16000, gold: 5000, minItems: 10, maxItems: 15 } as const;
export type VipCastleRun = {
  id: string; level: number; item_count: number; started_at: string;
  finishes_at: string; next_entry_at: string; claimed_at: string | null;
  reward_items: { id: string; name: string; rarity: string }[];
};
export type VipCastleState = { server_now: string; vip: boolean; run: VipCastleRun | null };
export function vipCastleCanClaim(run: VipCastleRun | null, now: number) {
  return !!run && !run.claimed_at && now >= Date.parse(run.finishes_at);
}
export function vipCastleCanStart(state: VipCastleState, now: number) {
  return state.vip && (!state.run || !!state.run.claimed_at && now >= Date.parse(state.run.next_entry_at));
}
export function vipCastleTime(deadline: string, now: number) {
  const minutes = Math.max(0, Math.ceil((Date.parse(deadline) - now) / 60000));
  return `${Math.floor(minutes / 60)} saat. ${minutes % 60} dəq`;
}