import { describe, expect, it } from "vitest";
import { activityTime, rankingKinds, rankings, rankingValue } from "@/lib/ranking-rules";

describe("real leaderboard rules", () => {
  it("includes the requested metrics with enemies directly before mobs", () => {
    expect(rankingKinds).toEqual(["wins", "rank", "gold", "enemies", "mobs", "active", "brilliant"]);
  });
  it("limits victories to 30 players", () => expect(rankings.wins.limit).toBe(30));
  it("limits the other rankings to 20 players", () => {
    for (const kind of rankingKinds.filter(k => k !== "wins")) expect(rankings[kind].limit).toBe(20);
  });
  it("retains the actual gold value", () => expect(rankingValue("gold", 2147471369)).toBe("2 147 471 369 Qızıl"));
  it("converts daily seconds without rounding up", () => expect(activityTime(8 * 3600 + 5 * 60 + 59)).toBe("8 saat. 5 deq."));
});