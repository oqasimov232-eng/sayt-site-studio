import { describe, it, expect } from "vitest";
import { dailyQuests, questPercent } from "@/lib/daily-quests-rules";
describe("daily quests", () => {
  it("300 mob → 1500 qızıl", () => expect(dailyQuests.find(q => q.key === "mobs300")).toMatchObject({ target: 300, gold: 1500 }));
  it("100 kordinat → 800 qızıl", () => expect(dailyQuests.find(q => q.key === "coord100")).toMatchObject({ target: 100, gold: 800 }));
  it("250 kordinat → 150 təcrübə", () => expect(dailyQuests.find(q => q.key === "coord250")).toMatchObject({ target: 250, exp: 150 }));
  it("550 kordinat → 400 təcrübə", () => expect(dailyQuests.find(q => q.key === "coord550")).toMatchObject({ target: 550, exp: 400 }));
  it("percent capped", () => expect(questPercent(700, 550)).toBe(100));
});
