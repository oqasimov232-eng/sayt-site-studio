import { describe, expect, it } from "vitest";
import { communicationBanSchema, isProfileViolation } from "../lib/moderation-rules";
const input = { player: "00000000-0000-4000-8000-000000000001", scope: "both", reason: "Təhqir" };
describe("administrator communication bans", () => {
  it.each([3600, 10800, 86400, 259200, 604800])("accepts requested duration %i seconds", seconds => {
    expect(communicationBanSchema.parse({ ...input, seconds }).seconds).toBe(seconds);
  });
  it("rejects arbitrary durations", () => expect(communicationBanSchema.safeParse({ ...input, seconds: 7200 }).success).toBe(false));
  it("requires the administrator's reason", () => expect(communicationBanSchema.safeParse({ ...input, seconds: 3600, reason: " " }).success).toBe(false));
  it.each(["chat", "mail", "both"])("allows scope %s", scope => expect(communicationBanSchema.parse({ ...input, seconds: 3600, scope }).scope).toBe(scope));
  it("removes a one-hour ban cancelled after thirty minutes from profile violations", () => {
    expect(isProfileViolation({ until_at: "2026-11-11T15:00:00Z", revoked_at: "2026-11-11T14:30:00Z" })).toBe(false);
  });
  it("retains a ban that expired normally", () => {
    expect(isProfileViolation({ until_at: "2026-11-11T15:00:00Z", revoked_at: null })).toBe(true);
  });
  it("retains a completed ban even if opened after expiry", () => {
    expect(isProfileViolation({ until_at: "2026-11-11T15:00:00Z", revoked_at: "2026-11-11T15:01:00Z" })).toBe(true);
  });
});