import { describe, expect, it } from "vitest";
import { pvpRank, pvpCanHelp, pvpAllowsPath, pvpLevelAllowed, shieldPlans, shieldOpening, shieldSeconds } from "@/lib/pvp-rules";
describe("PvP user rules", () => {
  it("allows a two-level difference in either direction but rejects three", () => {
    expect(pvpLevelAllowed(5,7)).toBe(true); expect(pvpLevelAllowed(5,3)).toBe(true);
    expect(pvpLevelAllowed(5,8)).toBe(false); expect(pvpLevelAllowed(5,2)).toBe(false);
  });
  it("awards four Rank for opposite positions", () => expect(pvpRank("insan","vampir")).toBe(4));
  it("awards one Rank for matching positions", () => expect(pvpRank("vampir","vampir")).toBe(1));
  it("permits only same-position helpers within one level", () => {
    expect(pvpCanHelp("insan",5,"insan",4)).toBe(true);
    expect(pvpCanHelp("insan",5,"insan",5)).toBe(true);
    expect(pvpCanHelp("insan",5,"insan",6)).toBe(true);
    expect(pvpCanHelp("insan",5,"insan",7)).toBe(false);
    expect(pvpCanHelp("insan",5,"vampir",5)).toBe(false);
  });
  it("confines every participant to their exact battle room", () => {
    expect(pvpAllowsPath("one","/pvp/one")).toBe(true);
    for(const path of ["/pvp/one/strike","/pvp/one/history","/pvp/one/help"]) expect(pvpAllowsPath("one",path)).toBe(true);
    for(const path of ["/online","/warrior","/pvp/two","/pvp/one/other","/"]) expect(pvpAllowsPath("one",path)).toBe(false);
  });
  it("prices one-hour shields at 5000 gold", () => expect(shieldPlans.find(p=>p.hours===1)?.gold).toBe(5000));
  it("prices three-hour shields at 50000 gold", () => expect(shieldPlans.find(p=>p.hours===3)?.gold).toBe(50000));
  it("prices one-day shields at 50000 gold", () => expect(shieldPlans.find(p=>p.hours===24)?.gold).toBe(50000));
  it.each([[30,10000],[10,50000],[0,100000]])("sets %i remaining minutes for %i gold", (minutes,gold) => expect(shieldOpening.find(o=>o.minutes===minutes)?.gold).toBe(gold));
  it("makes expired shields attackable", () => expect(shieldSeconds("2026-11-12T18:00:00Z",Date.parse("2026-11-12T18:00:00Z"))).toBe(0));
});