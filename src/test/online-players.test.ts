import { describe, expect, it } from "vitest";
import { prioritizeCurrentPlayer } from "@/lib/online-players";

describe("Online player ordering", () => {
  const players = [{ user_id: "newest" }, { user_id: "current" }, { user_id: "oldest" }];

  it("puts the signed-in player first without changing the remaining order", () => {
    expect(prioritizeCurrentPlayer(players, "current").map(player => player.user_id)).toEqual(["current", "newest", "oldest"]);
  });

  it("keeps the server order when the signed-in player is not listed", () => {
    expect(prioritizeCurrentPlayer(players, "absent").map(player => player.user_id)).toEqual(["newest", "current", "oldest"]);
  });
});
