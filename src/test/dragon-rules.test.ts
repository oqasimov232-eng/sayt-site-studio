import { describe, expect, it } from "vitest";
import { DRAGON_HP, DRAGON_PLAYER_HP, DRAGON_GROUP_LIMIT, DRAGON_MISTAKE_DAMAGE, dragonBoxes, dragonCanOpenBox, dragonAllowsPath, dragonHealthPercent, dragonIsOpen, dragonCanContinue } from "@/lib/dragon-rules";
describe("Dragon Castle", () => {
  it("opens entry only from 21:00 until 22:00 Baku", () => {
    for (const [time, open] of [["16:59:59",false],["17:00:00",true],["17:59:59",true],["18:00:00",false],["18:59:59",false],["19:00:00",false]] as const) expect(dragonIsOpen(new Date(`2026-11-12T${time}Z`))).toBe(open);
  });
  it("extends combat below 30 percent only until 23:00", () => {
    const created = new Date("2026-11-12T17:00:00Z");
    expect(dragonCanContinue(new Date("2026-11-12T18:00:00Z"),149999,created)).toBe(true);
    expect(dragonCanContinue(new Date("2026-11-12T18:00:00Z"),150000,created)).toBe(false);
    expect(dragonCanContinue(new Date("2026-11-12T18:00:00Z"),500000,created)).toBe(false);
    expect(dragonCanContinue(new Date("2026-11-12T18:40:00Z"),1,new Date("2026-11-12T18:15:00Z"))).toBe(false);
    expect(dragonCanContinue(new Date("2026-11-12T17:59:59Z"),500000,created)).toBe(true);
    expect(dragonCanContinue(new Date("2026-11-12T18:40:00Z"),0,created)).toBe(false);
    expect(dragonCanContinue(new Date("2026-11-12T18:59:59Z"),1,created)).toBe(true);
    expect(dragonCanContinue(new Date("2026-11-12T19:00:00Z"),1,created)).toBe(false);
    expect(dragonCanContinue(new Date("2026-11-13T17:30:00Z"),1,created)).toBe(false);
  });
  it("starts dragon at 500000 HP", () => expect(DRAGON_HP).toBe(500000));
  it("gives every player 2000 HP", () => expect(DRAGON_PLAYER_HP).toBe(2000));
  it("allows ten members", () => expect(DRAGON_GROUP_LIMIT).toBe(10));
  it("deducts 200 HP for a wrong position", () => expect(DRAGON_MISTAKE_DAMAGE).toBe(200));
  it.each([[1,3000],[2,5000],[3,10000],[4,50000],[5,70000]])("requires box %i's damage threshold", (box, cost) => { expect(dragonBoxes[box-1]).toBe(cost); expect(dragonCanOpenBox(cost-1,box,0,[])).toBe(false); expect(dragonCanOpenBox(cost,box,0,[])).toBe(true); });
  it("keeps points: 5000 damage opens both 3000 and 5000 boxes", () => { expect(dragonCanOpenBox(5000,1,0,[2])).toBe(true); expect(dragonCanOpenBox(5000,2,0,[1])).toBe(true); });
  it("opens each box only once", () => expect(dragonCanOpenBox(70000,1,0,[1])).toBe(false));
  it("keeps boxes closed while the dragon lives", () => expect(dragonCanOpenBox(70000,5,1,[])).toBe(false));
  it("allows profile visits without allowing the menu", () => { expect(dragonAllowsPath("g", "/warrior")).toBe(true); expect(dragonAllowsPath("g", "/game")).toBe(false); expect(dragonAllowsPath("g", "/castles/dragon/room/other")).toBe(false); });
  it("allows only own group pages", () => { expect(dragonAllowsPath("g","/castles/dragon/room/g/rewards")).toBe(true); expect(dragonAllowsPath("g","/bag")).toBe(false); });
  it("keeps health between zero and 100", () => { expect(dragonHealthPercent(250000,500000)).toBe(50); expect(dragonHealthPercent(-200,2000)).toBe(0); expect(dragonHealthPercent(2100,2000)).toBe(100); });
});