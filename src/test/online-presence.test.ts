import { QueryClient } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { subscribeOnlinePresence } from "@/lib/online-presence";

const mocks = vi.hoisted(() => ({ handlers: new Map<string, (event: { new: Record<string, unknown> }) => void>(), remove: vi.fn() }));
vi.mock("@/lib/game-data", () => ({ onlineQuery: { queryKey: ["online"] } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  channel: () => {
    const channel = {
      on: (_type: string, options: { event: string }, callback: (event: { new: Record<string, unknown> }) => void) => { mocks.handlers.set(options.event, callback); return channel; },
      subscribe: () => channel,
    };
    return channel;
  },
  removeChannel: mocks.remove,
} }));
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); mocks.handlers.clear(); });

it("moves a known player on the live event without fetching the entire list", () => {
  const cache = new QueryClient();
  cache.setQueryData(["online"], [{ user_id: "one", last_seen: "2026-12-16T21:56:01Z", profiles: { login: "One" } }, { user_id: "two", last_seen: "2026-12-16T21:56:02Z", profiles: { login: "Two" } }]);
  const invalidate = vi.spyOn(cache, "invalidateQueries");
  const stop = subscribeOnlinePresence(cache);
  mocks.handlers.get("UPDATE")?.({ new: { user_id: "one", last_seen: "2026-12-16T21:56:03Z" } });
  expect(cache.getQueryData<Array<{ user_id: string }>>(["online"])?.map(row => row.user_id)).toEqual(["one", "two"]);
  mocks.handlers.get("UPDATE")?.({ new: { user_id: "two", last_seen: "2026-12-16T21:56:04Z" } });
  expect(cache.getQueryData<Array<{ user_id: string }>>(["online"])?.map(row => row.user_id)).toEqual(["two", "one"]);
  expect(invalidate).not.toHaveBeenCalled();
  stop(); expect(mocks.remove).toHaveBeenCalledTimes(1);
});

it("combines new-player events into one read and cancels pending work on departure", () => {
  vi.useFakeTimers();
  const cache = new QueryClient(); const invalidate = vi.spyOn(cache, "invalidateQueries");
  const stop = subscribeOnlinePresence(cache);
  for (let i = 0; i < 10; i++) mocks.handlers.get("INSERT")?.({ new: {} });
  vi.advanceTimersByTime(250);
  expect(invalidate).toHaveBeenCalledTimes(1);
  mocks.handlers.get("INSERT")?.({ new: {} });
  stop(); vi.advanceTimersByTime(250);
  expect(invalidate).toHaveBeenCalledTimes(1);
});