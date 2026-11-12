import { describe, expect, it } from "vitest";
import { DRAGON_HP, DRAGON_PLAYER_HP, DRAGON_GROUP_LIMIT, DRAGON_MISTAKE_DAMAGE, dragonBoxes, dragonCanOpenBox, dragonHealthPercent, dragonIsOpen } from "@/lib/dragon-rules";
describe("Dragon Castle", () => {
  it("opens at any hour for immediate testing", () => { for (let h=0; h<24; h++) expect(dragonIsOpen(new Date(`2026-11-12T${String(h).padStart(2,"0")}:00:00Z`))).toBe(true); });
  it("starts dragon at 500000 HP", () => expect(DRAGON_HP).toBe(500000));
  it("gives every player 2000 HP", () => expect(DRAGON_PLAYER_HP).toBe(2000));
  it("allows ten members", () => expect(DRAGON_GROUP_LIMIT).toBe(10));
  it("deducts 200 HP for a wrong position", () => expect(DRAGON_MISTAKE_DAMAGE).toBe(200));
  it.each([[1,3000],[2,5000],[3,10000],[4,50000],[5,70000]])("requires box %i's damage threshold", (box, cost) => { expect(dragonBoxes[box-1]).toBe(cost); expect(dragonCanOpenBox(cost-1,0,box)).toBe(false); expect(dragonCanOpenBox(cost,0,box)).toBe(true); });
  it("cannot reuse spent points", () => { expect(dragonCanOpenBox(6000,3000,1)).toBe(true); expect(dragonCanOpenBox(6000,3001,1)).toBe(false); });
  it("keeps health between zero and 100", () => { expect(dragonHealthPercent(250000,500000)).toBe(50); expect(dragonHealthPercent(-200,2000)).toBe(0); expect(dragonHealthPercent(2100,2000)).toBe(100); });
});