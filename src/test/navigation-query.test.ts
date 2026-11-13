import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { navigationQuery } from "../lib/navigation-query";

describe("navigation access checks", () => {
  it("reuses a checked inactive state without another request", async () => {
    const cache = new QueryClient();
    const queryFn = vi.fn(async () => null);
    const options = { queryKey: ["access", "player-a"], queryFn };
    await navigationQuery(cache, options);
    await navigationQuery(cache, options);
    expect(queryFn).toHaveBeenCalledTimes(1);
    cache.clear();
  });
  it("does not reuse invalidated access after a battle starts", async () => {
    const cache = new QueryClient();
    const queryFn = vi.fn<() => Promise<string | null>>().mockResolvedValueOnce(null).mockResolvedValue("battle-a");
    const options = { queryKey: ["access", "player-a"], queryFn };
    await navigationQuery(cache, options);
    await cache.invalidateQueries({ queryKey: options.queryKey });
    expect(await navigationQuery(cache, options)).toBe("battle-a");
    expect(queryFn).toHaveBeenCalledTimes(2);
    cache.clear();
  });
  it("isolates checks for different players", async () => {
    const cache = new QueryClient();
    await navigationQuery(cache, { queryKey: ["access", "player-a"], queryFn: async () => "battle-a" });
    expect(await navigationQuery(cache, { queryKey: ["access", "player-b"], queryFn: async () => null })).toBeNull();
    cache.clear();
  });
});
describe("instant navigation", () => {
  it("answers from an older cached state without waiting and refreshes in background", async () => {
    const cache = new QueryClient();
    let resolve!: (v: string | null) => void;
    const queryFn = vi.fn<() => Promise<string | null>>().mockResolvedValueOnce(null).mockImplementation(() => new Promise(r => { resolve = r; }));
    const options = { queryKey: ["access", "player-c"], queryFn };
    await navigationQuery(cache, options);
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 10_000);
    expect(await navigationQuery(cache, options)).toBeNull();
    expect(queryFn).toHaveBeenCalledTimes(2);
    resolve("battle-c"); vi.restoreAllMocks(); cache.clear();
  });
});
