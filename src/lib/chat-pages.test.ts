import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { chatPageQuery } from "./chat-pages";

const mock = vi.hoisted(() => {
  const response = { data: [] as { id: string }[], count: 0, error: null };
  const chain = {
    select: vi.fn(), eq: vi.fn(), order: vi.fn(), range: vi.fn(),
  };
  return { response, chain, from: vi.fn() };
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mock.from } }));

beforeEach(() => {
  vi.clearAllMocks();
  mock.response.data = [];
  mock.response.count = 0;
  mock.from.mockReturnValue(mock.chain);
  mock.chain.select.mockReturnValue(mock.chain);
  mock.chain.eq.mockReturnValue(mock.chain);
  mock.chain.order.mockReturnValue(mock.chain);
  mock.chain.range.mockImplementation(async () => mock.response);
});

describe("cleared chat pagination", () => {
  it.each([undefined, "clan-one"])("reads ten messages per page for channel %s", async clan => {
    const client = new QueryClient();
    mock.response.data = Array.from({ length: 10 }, (_, i) => ({ id: `message-${i}` }));
    mock.response.count = 21;
    const first = await client.fetchQuery(chatPageQuery(1, clan));
    expect(first.messages).toHaveLength(10);
    expect(first.pages).toBe(3);
    expect(mock.chain.range).toHaveBeenLastCalledWith(0, 9);
    await client.fetchQuery(chatPageQuery(2, clan));
    expect(mock.chain.range).toHaveBeenLastCalledWith(10, 19);
    client.clear();
  });
  it.each([undefined, "clan-one"])("uses the exact message count for channel %s", async clan => {
    const client = new QueryClient();
    mock.response.data = [{ id: "message-one" }];
    mock.response.count = 31;
    const result = await client.fetchQuery(chatPageQuery(1, clan));
    expect(mock.chain.select).toHaveBeenCalledWith(expect.any(String), { count: "exact" });
    expect(result.pages).toBe(4);
    client.clear();
  });

  it("returns one page for an empty first page even if a stale count remains", async () => {
    const client = new QueryClient();
    mock.response.count = 150;
    const result = await client.fetchQuery(chatPageQuery());
    expect(result).toEqual({ messages: [], pages: 1 });
    client.clear();
  });

  it("clears all cached general-chat pages without clearing clan messages", async () => {
    const client = new QueryClient();
    const previous = { messages: [{ id: "old", body: "test", created_at: "2026-11-28T19:00:00Z", message_color: "normal", user_id: "player-one", profiles: { id: "player-one", login: "Player", level: 2, side: "insan", vip_until: null } }], pages: 10 };
    client.setQueryData(chatPageQuery(1).queryKey, previous);
    client.setQueryData(chatPageQuery(7).queryKey, previous);
    client.setQueryData(chatPageQuery(1, "clan-one").queryKey, previous);
    await client.cancelQueries({ queryKey: ["chat"] });
    client.setQueriesData({ queryKey: ["chat", "page"] }, { messages: [], pages: 1 });
    expect(client.getQueryData(chatPageQuery(1).queryKey)).toEqual({ messages: [], pages: 1 });
    expect(client.getQueryData(chatPageQuery(7).queryKey)).toEqual({ messages: [], pages: 1 });
    expect(client.getQueryData(chatPageQuery(1, "clan-one").queryKey)).toEqual(previous);
    client.clear();
  });
});