import { describe, it, expect } from "vitest";
import { dailyQuests, questCompleters, questPercent, questText } from "@/lib/daily-quests-rules";
describe("daily quests", () => {
  it("300 mob → 10000 qızıl", () => expect(dailyQuests.find(q => q.key === "mobs300")).toMatchObject({ target: 300, gold: 10000 }));
  it("100 kordinat → 9000 qızıl", () => expect(dailyQuests.find(q => q.key === "coord100")).toMatchObject({ target: 100, gold: 9000 }));
  it("250 kordinat → 150 təcrübə", () => expect(dailyQuests.find(q => q.key === "coord250")).toMatchObject({ target: 250, exp: 150 }));
  it("550 kordinat → 400 təcrübə", () => expect(dailyQuests.find(q => q.key === "coord550")).toMatchObject({ target: 550, exp: 400 }));
  it("hədəf kordinat oyunçunun başlanğıcına görə dəqiq yazılır", () => {
    const q = dailyQuests.find(x => x.key === "coord100");
    if (!q) throw new Error("Kordinat tapşırığı tapılmadı");
    expect(questText(q, 245)).toBe("The Castle of Light-da 345 kordinatına çatmaq.");
    expect(questText(q, 40)).toBe("The Castle of Light-da 140 kordinatına çatmaq.");
  });
  it("keçənlər hər tapşırıq üzrə ayrıca sayılır, keçən yoxdursa 0", () => {
    const all = [{ quest: "coord100", login: "a" }, { quest: "coord250", login: "a" }, { quest: "coord100", login: "b" }];
    expect(questCompleters(all, "coord100").map(c => c.login)).toEqual(["a", "b"]);
    expect(questCompleters(all, "coord550")).toHaveLength(0);
  });
  it("percent capped", () => expect(questPercent(700, 550)).toBe(100));
});
