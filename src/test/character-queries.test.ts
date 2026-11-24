import { beforeEach, describe, expect, it, vi } from "vitest";
import { PageQueryClient } from "../lib/page-query-client";

const mocks = vi.hoisted(() => {
  const chain = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn(), then: vi.fn() };
  return { chain, from: vi.fn(), rpc: vi.fn() };
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from, rpc: mocks.rpc } }));
import { equippedItemsQuery } from "../lib/items-data";
import { playerAvatarQuery } from "../lib/visual-products-data";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.from.mockReturnValue(mocks.chain);
  mocks.chain.select.mockReturnValue(mocks.chain);
  mocks.chain.eq.mockReturnValue(mocks.chain);
  mocks.chain.maybeSingle.mockResolvedValue({ data: { user_id: "player-a", image_url: "avatar-a", product_id: "product-a" }, error: null });
  mocks.chain.then.mockImplementation((resolve: (value: unknown) => unknown) => Promise.resolve({ data: [{ id: "worn-a", equipped: true, item: { id: "catalog-a" } }], error: null }).then(resolve));
});

describe("bounded character reads", () => {
  it("reads only the target's worn items without settling unrelated auctions", async () => {
    const cache = new PageQueryClient();
    const rows = await cache.ensureQueryData(equippedItemsQuery("player-a"));
    expect(mocks.from).toHaveBeenCalledWith("player_items");
    expect(mocks.chain.eq.mock.calls).toEqual([["user_id", "player-a"], ["equipped", true], ["on_auction", false]]);
    expect(rows.map(row => row.id)).toEqual(["worn-a"]);
    expect(mocks.rpc).not.toHaveBeenCalled();
    cache.clear();
  });

  it("fetches only one player's avatar instead of every image", async () => {
    const cache = new PageQueryClient();
    const avatar = await cache.ensureQueryData(playerAvatarQuery("player-a"));
    expect(mocks.from).toHaveBeenCalledWith("player_avatars");
    expect(mocks.chain.select).toHaveBeenCalledWith("image_url,product_id,user_id");
    expect(mocks.chain.eq).toHaveBeenCalledWith("user_id", "player-a");
    expect(avatar?.image_url).toBe("avatar-a");
    expect(mocks.chain.maybeSingle).toHaveBeenCalledTimes(1);
    cache.clear();
  });

  it("invalidates narrowed equipment after the same equip/unequip action as the bag", async () => {
    const cache = new PageQueryClient();
    const options = equippedItemsQuery("player-a");
    expect((await cache.ensureQueryData(options)).map(row => row.id)).toEqual(["worn-a"]);
    mocks.chain.then.mockImplementation((resolve: (value: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(resolve));
    await cache.invalidateQueries({ queryKey: ["owned", "player-a"] });
    expect(cache.getQueryState(options.queryKey)?.isInvalidated).toBe(true);
    expect(await cache.ensureQueryData(options)).toEqual([]);
    expect(mocks.from).toHaveBeenCalledTimes(2);
    cache.clear();
  });

  it("refreshes the target avatar after purchase or cancellation invalidates the catalog prefix", async () => {
    const cache = new PageQueryClient();
    const options = playerAvatarQuery("player-a");
    await cache.ensureQueryData(options);
    await cache.ensureQueryData(options);
    expect(mocks.from).toHaveBeenCalledTimes(1);
    mocks.chain.maybeSingle.mockResolvedValue({ data: null, error: null });
    await cache.invalidateQueries({ queryKey: ["player-avatars"] });
    expect(await cache.ensureQueryData(options)).toBeNull();
    expect(mocks.from).toHaveBeenCalledTimes(2);
    cache.clear();
  });
});