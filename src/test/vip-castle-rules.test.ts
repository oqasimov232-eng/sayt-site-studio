import { describe, expect, it } from "vitest";
import { vipCastleCanClaim, vipCastleCanStart, vipCastleReward, VIP_CASTLE_HOURS, VIP_CASTLE_COOLDOWN_HOURS, type VipCastleRun } from "@/lib/vip-castle-rules";
const start = Date.parse("2026-11-11T12:00:00Z");
const run: VipCastleRun = { id: "run", level: 3, item_count: 12, started_at: new Date(start).toISOString(), finishes_at: new Date(start + 10 * 3600000).toISOString(), next_entry_at: new Date(start + 24 * 3600000).toISOString(), claimed_at: null, reward_items: [] };
describe("VIP Castle", () => {
  it("requires VIP status", () => expect(vipCastleCanStart({ vip: false, server_now: "", run: null }, start)).toBe(false));
  it("only permits claims after ten hours", () => { expect(VIP_CASTLE_HOURS).toBe(10); expect(vipCastleCanClaim(run, start + 10 * 3600000 - 1)).toBe(false); expect(vipCastleCanClaim(run, start + 10 * 3600000)).toBe(true); });
  it("requires 24 hours between starts", () => { const state = { vip: true, server_now: "", run: { ...run, claimed_at: run.finishes_at } }; expect(VIP_CASTLE_COOLDOWN_HOURS).toBe(24); expect(vipCastleCanStart(state, start + 24 * 3600000 - 1)).toBe(false); expect(vipCastleCanStart(state, start + 24 * 3600000)).toBe(true); });
  it("does not permit double claims", () => expect(vipCastleCanClaim({ ...run, claimed_at: run.finishes_at }, start + 25 * 3600000)).toBe(false));
  it("does not replace an unclaimed expedition", () => expect(vipCastleCanStart({ vip: true, server_now: "", run }, start + 25 * 3600000)).toBe(false));
  it("grants 16000 EXP", () => expect(vipCastleReward.exp).toBe(16000));
  it("grants 5000 gold", () => expect(vipCastleReward.gold).toBe(5000));
  it("records 500 mobs and 450 wins", () => { expect(vipCastleReward.mobs).toBe(500); expect(vipCastleReward.wins).toBe(450); });
  it("grants ten to fifteen items", () => { expect(vipCastleReward.minItems).toBe(10); expect(vipCastleReward.maxItems).toBe(15); });
});