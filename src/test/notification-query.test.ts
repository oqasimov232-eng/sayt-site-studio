import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";

const mock = vi.hoisted(() => ({ from: vi.fn(), readGameTime: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mock.from } }));
vi.mock("@/lib/game-time.functions", () => ({ readGameTime: mock.readGameTime }));
import { systemMessagesQuery, systemUnreadQuery } from "@/lib/game-data";
import { mailUnreadQuery } from "@/lib/mail-data";
import { shopItemsQuery } from "@/lib/items-data";

function response(result: object) {
  const chain = { select: vi.fn(), eq: vi.fn(), in: vi.fn(), order: vi.fn(), range: vi.fn() };
  for (const method of [chain.select, chain.eq, chain.in, chain.order]) method.mockReturnValue(chain);
  chain.range.mockResolvedValue(result);
  Object.assign(chain, { then: (resolve: (value: object) => unknown) => Promise.resolve(result).then(resolve) });
  mock.from.mockReturnValue(chain);
  return chain;
}
beforeEach(() => vi.clearAllMocks());
describe("lightweight game queries", () => {
  it("fetches only the unread system count, not message bodies", async () => {
    const chain = response({ count: 142, error: null });
    const cache = new QueryClient();
    expect(await cache.fetchQuery(systemUnreadQuery("player-a"))).toBe(142);
    expect(chain.select).toHaveBeenCalledWith("id", { count: "exact", head: true });
    expect(chain.eq).toHaveBeenCalledWith("user_id", "player-a");
    expect(chain.eq).toHaveBeenCalledWith("is_read", false);
    expect(chain.in).toHaveBeenCalledWith("event_kind", ["friend", "auction", "ban", "shop", "transfer"]);
    await cache.invalidateQueries({ queryKey: ["sysmsg", "player-a"] });
    expect(cache.getQueryState(systemUnreadQuery("player-a").queryKey)?.isInvalidated).toBe(true);
    cache.clear();
  });
  it("counts incoming unread mail without downloading conversations", async () => {
    const chain = response({ count: 12, error: null });
    const cache = new QueryClient();
    expect(await cache.fetchQuery(mailUnreadQuery("player-a"))).toBe(12);
    expect(chain.select).toHaveBeenCalledWith("id", { count: "exact", head: true });
    expect(chain.eq).toHaveBeenCalledWith("recipient_id", "player-a");
    await cache.invalidateQueries({ queryKey: ["mail", "player-a"] });
    expect(cache.getQueryState(mailUnreadQuery("player-a").queryKey)?.isInvalidated).toBe(true);
    cache.clear();
  });
  it("returns twenty system messages and detects a following page", async () => {
    const rows = Array.from({ length: 21 }, (_, i) => ({ id: `message-${i}` }));
    const chain = response({ data: rows, error: null });
    const cache = new QueryClient();
    const result = await cache.fetchQuery(systemMessagesQuery("player-a", 2));
    expect(chain.range).toHaveBeenCalledWith(20, 40);
    expect(result.messages).toEqual(rows.slice(0, 20));
    expect(result.hasNext).toBe(true);
    cache.clear();
  });
  it("does not include encoded artwork in shop list requests", async () => {
    const chain = response({ data: [], error: null });
    const cache = new QueryClient();
    await cache.fetchQuery(shopItemsQuery(3));
    expect(chain.select).toHaveBeenCalledWith("id,name,level,price_gold,slot");
    cache.clear();
  });
});