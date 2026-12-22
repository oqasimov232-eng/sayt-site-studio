import { describe, expect, it } from "vitest";
import { factionCanBuy, factionEntryOpen } from "@/lib/faction-tournament-rules";
describe("faction tournament admission", () => {
  it("blocks purchases and menu invitations while sales are closed", () => { expect(factionCanBuy(12, "insan", 100000, false, 7200, false)).toBe(false); expect(factionCanBuy(12, "insan", 100000, false, 7200, true)).toBe(true); });
  it("requires level three", () => { expect(factionCanBuy(2, "insan", 20000, false, 3600)).toBe(false); expect(factionCanBuy(3, "insan", 20000, false, 3600)).toBe(true); });
  it("costs 20000 gold", () => { expect(factionCanBuy(3, "vampir", 19999, false, 3600)).toBe(false); expect(factionCanBuy(3, "vampir", 20000, false, 3600)).toBe(true); });
  it("admits only the two positions", () => { expect(factionCanBuy(12, "neytral", 100000, false, 3600)).toBe(false); });
  it("allows one ticket", () => { expect(factionCanBuy(3, "insan", 100000, true, 3600)).toBe(false); });
  it("requires one hour of daily activity", () => { expect(factionCanBuy(3, "insan", 20000, false, 3599)).toBe(false); expect(factionCanBuy(3, "insan", 20000, false, 3600)).toBe(true); });
  it("opens at 20:00 Baku and closes at 20:05", () => {
    const event = "2026-12-20T16:00:00Z", until = "2026-12-20T16:05:00Z";
    expect(factionEntryOpen("2026-12-20T15:59:59Z", event, until)).toBe(false);
    expect(factionEntryOpen(event, event, until)).toBe(true);
    expect(factionEntryOpen("2026-12-20T16:04:59Z", event, until)).toBe(true);
    expect(factionEntryOpen(until, event, until)).toBe(false);
  });
});