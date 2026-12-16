import { QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { PageQueryClient } from "../lib/page-query-client";

describe("cached page navigation", () => {
  it("disables every automatic refresh override while retaining explicit reads", async () => {
    const cache = new PageQueryClient();
    const queryFn = vi.fn(async () => ({ gold: 100 }));
    const options = { queryKey: ["manual-online"], queryFn, refetchInterval: 3000, refetchOnWindowFocus: true, refetchOnReconnect: true, refetchOnMount: "always" as const };
    const defaults = cache.defaultQueryOptions(options);
    expect(defaults.refetchInterval).toBe(false);
    expect(defaults.refetchOnWindowFocus).toBe(false);
    expect(defaults.refetchOnReconnect).toBe(false);
    expect(defaults.refetchOnMount).toBe(false);
    expect(cache.defaultQueryOptions({ ...options, refetchInterval: () => 5000 }).refetchInterval).toBe(false);
    const observer = new QueryObserver(cache, options);
    await observer.refetch();
    expect(queryFn).toHaveBeenCalledTimes(1);
    await observer.refetch();
    expect(queryFn).toHaveBeenCalledTimes(2);
    expect(cache.getQueryData(options.queryKey)).toEqual({ gold: 100 });
    observer.destroy();
    cache.clear();
  });

  it("makes zero timer requests during a minute of idle time", async () => {
    vi.useFakeTimers();
    const cache = new PageQueryClient();
    const queryFn = vi.fn(async () => 1);
    const queryKey = ["idle-chat"];
    cache.setQueryData(queryKey, 0);
    const observer = new QueryObserver(cache, { queryKey, queryFn, staleTime: 0, refetchInterval: 3000, refetchOnMount: "always" });
    const unsubscribe = observer.subscribe(() => {});
    try {
      await vi.advanceTimersByTimeAsync(60_000);
      expect(queryFn).toHaveBeenCalledTimes(0);
      await observer.refetch();
      expect(queryFn).toHaveBeenCalledTimes(1);
      expect(cache.getQueryData(queryKey)).toBe(1);
    } finally {
      unsubscribe();
      observer.destroy();
      cache.clear();
      vi.useRealTimers();
    }
  });

  it("waits for expired game data and deduplicates concurrent navigation reads", async () => {
    const cache = new PageQueryClient();
    const queryKey = ["profile", "player-a"];
    cache.setQueryData(queryKey, { gold: 100 }, { updatedAt: 1 });
    let finish: ((data: { gold: number }) => void) | undefined;
    const queryFn = vi.fn(() => new Promise<{ gold: number }>(resolve => { finish = resolve; }));
    const options = { queryKey, queryFn, staleTime: 20_000 };
    let completed = false;
    const first = cache.ensureQueryData(options).then(data => { completed = true; return data; });
    const second = cache.ensureQueryData(options);
    await Promise.resolve();
    expect(completed).toBe(false);
    expect(queryFn).toHaveBeenCalledTimes(1);
    finish?.({ gold: 150 });
    expect(await first).toEqual({ gold: 150 });
    expect(await second).toEqual({ gold: 150 });
    expect(cache.getQueryData(queryKey)).toEqual({ gold: 150 });
    cache.clear();
  });

  it("waits for the latest value on every dynamic page navigation", async () => {
    const cache = new PageQueryClient();
    const queryKey = ["profile", "player-a"];
    cache.setQueryData(queryKey, { gold: 100 }, { updatedAt: Date.now() - 1_000 });
    let finish: ((data: { gold: number }) => void) | undefined;
    const queryFn = vi.fn(() => new Promise<{ gold: number }>(resolve => { finish = resolve; }));
    let completed = false;
    const read = cache.ensureQueryData({ queryKey, queryFn, staleTime: 5_000 }).then(data => { completed = true; return data; });
    await Promise.resolve();
    expect(completed).toBe(false);
    expect(queryFn).toHaveBeenCalledTimes(1);
    finish?.({ gold: 150 });
    expect(await read).toEqual({ gold: 150 });
    expect(cache.getQueryData(queryKey)).toEqual({ gold: 150 });
    cache.clear();
  });

  it("still waits when a page must always be fresh", async () => {
    const cache = new PageQueryClient();
    const queryKey = ["battle", "b1"];
    cache.setQueryData(queryKey, { hp: 10 }, { updatedAt: Date.now() - 2_000 });
    expect(await cache.ensureQueryData({ queryKey, queryFn: async () => ({ hp: 5 }), staleTime: 0 })).toEqual({ hp: 5 });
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