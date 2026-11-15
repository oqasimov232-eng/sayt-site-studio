import { expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { refreshBattle } from "../lib/battle-refresh";

it("starts all refreshes together and releases hits after the next round, not secondary reads", async () => {
  const cache = new QueryClient();
  let finishRound: (() => void) | undefined;
  const refresh = vi.spyOn(cache, "invalidateQueries").mockImplementation(filters => {
    if (filters?.queryKey?.[0] === "battle") return new Promise<void>(resolve => { finishRound = resolve; });
    return new Promise<void>(() => {});
  });
  const pending = refreshBattle(cache, "round-2", "player");
  expect(refresh.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
    ["profile", "player"], ["arena"], ["mob-access", "player"], ["battle", "round-2"],
  ]);
  expect(finishRound).toBeTypeOf("function");
  finishRound?.();
  await pending;
  cache.clear();
});