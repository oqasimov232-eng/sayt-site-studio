import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

const filters: Array<[string, unknown]> = [];
const select = vi.fn();
const builder = {
  select: (...args: unknown[]) => { select(...args); return builder; },
  eq: (key: string, value: unknown) => { filters.push([key, value]); return builder; },
  then: (resolve: (value: { count: number; error: null }) => unknown) => Promise.resolve({ count: 3, error: null }).then(resolve),
};
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => builder, rpc: vi.fn(async () => ({ error: null })) } }));
import { bagItemCountQuery, bagStoneCountQuery, bagPotionCountQuery } from "../lib/menu-counts";
import { supabase } from "@/integrations/supabase/client";

describe("lightweight menu inventory", () => {
  it("reads all counts without waiting for auction settlement", async () => {
    vi.mocked(supabase.rpc).mockClear();
    const cache = new QueryClient();
    expect(await Promise.all([cache.fetchQuery(bagItemCountQuery("player")), cache.fetchQuery(bagStoneCountQuery("player")), cache.fetchQuery(bagPotionCountQuery("player"))])).toEqual([3, 3, 3]);
    expect(supabase.rpc).not.toHaveBeenCalled();
    cache.clear();
  });
  it("counts only non-auction potions without downloading their images", async () => {
    filters.length = 0; select.mockClear();
    const cache = new QueryClient();
    expect(await cache.fetchQuery(bagPotionCountQuery("player"))).toBe(3);
    expect(filters).toEqual([["user_id", "player"], ["on_auction", false], ["item.kind", "potion"]]);
    expect(select).toHaveBeenCalledWith("id,item:game_consumables!inner(kind)", { count: "exact", head: true });
    cache.clear();
  });
  it("counts only unequipped non-auction items without retrieving image rows", async () => {
    filters.length = 0; select.mockClear();
    const cache = new QueryClient();
    expect(await cache.fetchQuery(bagItemCountQuery("player"))).toBe(3);
    expect(filters).toEqual([["user_id", "player"], ["on_auction", false], ["equipped", false]]);
    expect(select).toHaveBeenCalledWith("id", { count: "exact", head: true });
    await cache.invalidateQueries({ queryKey: ["owned", "player"] });
    expect(cache.getQueryState(["owned", "player", "count"])?.isInvalidated).toBe(true);
    cache.clear();
  });
  it("counts stones, excludes potions and follows consumable invalidations", async () => {
    filters.length = 0; select.mockClear();
    const cache = new QueryClient();
    expect(await cache.fetchQuery(bagStoneCountQuery("player"))).toBe(3);
    expect(filters).toContainEqual(["item.kind", "stone"]);
    expect(filters).toContainEqual(["on_auction", false]);
    expect(select).toHaveBeenCalledWith("id,item:game_consumables!inner(kind)", { count: "exact", head: true });
    await cache.invalidateQueries({ queryKey: ["consumables-owned", "player"] });
    expect(cache.getQueryState(["consumables-owned", "player", "stones-count"])?.isInvalidated).toBe(true);
    cache.clear();
  });
});