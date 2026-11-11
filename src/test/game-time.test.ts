import { describe, expect, it } from "vitest";
import { bakuClock, bakuDate, playerIsOnline } from "@/lib/game-time";
describe("Authoritative player time", () => {
  it("uses server time for presence despite an incorrect tablet clock", () => {
    const now = Date.parse("2026-11-11T12:33:00Z");
    expect(playerIsOnline("2026-11-11T12:32:00Z", now)).toBe(true);
    expect(playerIsOnline("2026-11-11T12:23:00Z", now)).toBe(false);
  });
  it("formats Baku afternoon and midnight with an unambiguous 24-hour clock", () => {
    expect(bakuClock(Date.parse("2026-11-11T12:33:00Z"))).toBe("16:33");
    expect(bakuClock(Date.parse("2026-11-11T20:00:00Z"))).toBe("00:00");
  });
  it("uses Baku's calendar day for today's activity", () => expect(bakuDate(Date.parse("2026-11-11T20:01:00Z"))).toBe("2026-11-12"));
});