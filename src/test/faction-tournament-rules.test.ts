import { describe, expect, it } from "vitest";
import { factionCanBuy, factionEntryOpen } from "@/lib/faction-tournament-rules";
describe("faction tournament admission", () => {
  it("requires level three", () => { expect(factionCanBuy(2, "insan", 20000, false)).toBe(false); expect(factionCanBuy(3, "insan", 20000, false)).toBe(true); });
  it("costs 20000 gold", () => { expect(factionCanBuy(3, "vampir", 19999, false)).toBe(false); expect(factionCanBuy(3, "vampir", 20000, false)).toBe(true); });
  it("admits only the two positions", () => { expect(factionCanBuy(12, "neytral", 100000, false)).toBe(false); });
  it("allows one ticket", () => { expect(factionCanBuy(3, "insan", 100000, true)).toBe(false); });
  it("opens at 23:30 Baku and closes at 23:35", () => {
    const event = "2026-12-20T19:30:00Z", until = "2026-12-20T19:35:00Z";
    expect(factionEntryOpen("2026-12-20T19:29:59Z", event, until)).toBe(false);
    expect(factionEntryOpen(event, event, until)).toBe(true);
    expect(factionEntryOpen("2026-12-20T19:34:59Z", event, until)).toBe(true);
    expect(factionEntryOpen(until, event, until)).toBe(false);
  });
});