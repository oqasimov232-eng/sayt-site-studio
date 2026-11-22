import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { consumeBattleEntry, rememberBattleEntry } from "../lib/battle-entry";

describe("confirmed attack entry", () => {
  it("reuses the confirmed battle exactly once", () => {
    const cache = new QueryClient();
    rememberBattleEntry(cache, "player", "battle");
    expect(cache.getQueryData(["mob-access", "player"])).toEqual({ id: "battle" });
    expect(consumeBattleEntry(cache, "player", "/battle/battle")).toEqual({ id: "battle" });
    expect(consumeBattleEntry(cache, "player", "/battle/battle")).toBeUndefined();
    cache.clear();
  });
  it("never skips checks for another player or destination", () => {
    const cache = new QueryClient();
    rememberBattleEntry(cache, "player", "battle");
    expect(consumeBattleEntry(cache, "other", "/battle/battle")).toBeUndefined();
    rememberBattleEntry(cache, "player", "battle");
    expect(consumeBattleEntry(cache, "player", "/game")).toBeUndefined();
    expect(consumeBattleEntry(cache, "player", "/battle/battle")).toBeUndefined();
    cache.clear();
  });
});