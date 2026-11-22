import { describe, expect, it, vi } from "vitest";
import { PageQueryClient } from "../lib/page-query-client";

describe("cached page navigation", () => {
  it("opens a cached page before the background response arrives", async () => {
    const cache = new PageQueryClient();
    const queryKey = ["profile", "player-a"];
    cache.setQueryData(queryKey, { gold: 100 }, { updatedAt: 1 });
    let finish: ((data: { gold: number }) => void) | undefined;
    const queryFn = vi.fn(() => new Promise<{ gold: number }>(resolve => { finish = resolve; }));
    const options = { queryKey, queryFn, staleTime: 20_000 };
    expect(await cache.ensureQueryData(options)).toEqual({ gold: 100 });
    expect(await cache.ensureQueryData(options)).toEqual({ gold: 100 });
    expect(queryFn).toHaveBeenCalledTimes(1);
    const refreshed = cache.fetchQuery(options);
    finish?.({ gold: 150 });
    await refreshed;
    expect(cache.getQueryData(queryKey)).toEqual({ gold: 150 });
    cache.clear();
  });

  it("keeps fresh data without making another request", async () => {
    const cache = new PageQueryClient();
    const queryKey = ["owned", "player-a"];
    cache.setQueryData(queryKey, ["item-a"]);
    const queryFn = vi.fn(async () => ["item-b"]);
    expect(await cache.ensureQueryData({ queryKey, queryFn, staleTime: 60_000 })).toEqual(["item-a"]);
    expect(queryFn).not.toHaveBeenCalled();
    cache.clear();
  });

  it("waits for confirmed inventory changes instead of showing the old bag", async () => {
    const cache = new PageQueryClient();
    const queryKey = ["owned", "player-a"];
    cache.setQueryData(queryKey, ["sold-item"]);
    await cache.invalidateQueries({ queryKey });
    expect(await cache.ensureQueryData({ queryKey, queryFn: async () => [] })).toEqual([]);
    cache.clear();
  });

  it("loads uncached pages and isolates different players", async () => {
    const cache = new PageQueryClient();
    cache.setQueryData(["profile", "player-a"], { gold: 100 });
    expect(await cache.ensureQueryData({ queryKey: ["profile", "player-b"], queryFn: async () => ({ gold: 20 }) })).toEqual({ gold: 20 });
    expect(cache.getQueryData(["profile", "player-a"])).toEqual({ gold: 100 });
    expect(new PageQueryClient().getQueryData(["profile", "player-a"])).toBeUndefined();
    cache.clear();
  });
});