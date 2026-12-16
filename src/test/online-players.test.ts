import { describe, expect, it } from "vitest";
import { orderOnlinePlayers, updateOnlinePresence } from "@/lib/online-players";

describe("Online player ordering", () => {
  const players = [{ user_id: "newest", last_seen: "2026-12-16T21:56:03Z" }, { user_id: "current", last_seen: "2026-12-16T21:56:02Z" }, { user_id: "oldest", last_seen: "2026-12-16T21:56:01Z" }];

  it("does not pin the signed-in player above a more recent player", () => {
    expect(orderOnlinePlayers(players).map(player => player.user_id)).toEqual(["newest", "current", "oldest"]);
  });

  it("moves a player first on activity and second when another player acts", () => {
    const first = updateOnlinePresence(players, "current", "2026-12-16T21:56:04Z");
    expect(first.map(player => player.user_id)).toEqual(["current", "newest", "oldest"]);
    expect(updateOnlinePresence(first, "oldest", "2026-12-16T21:56:05Z").map(player => player.user_id)).toEqual(["oldest", "current", "newest"]);
    expect(players[1]?.last_seen).toBe("2026-12-16T21:56:02Z");
  });

  it("ignores late older events", () => {
    expect(updateOnlinePresence(players, "current", "2026-12-16T21:56:00Z")).toEqual(players);
  });
});
