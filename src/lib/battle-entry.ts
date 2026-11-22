import type { QueryClient } from "@tanstack/react-query";

const entries = new WeakMap<QueryClient, { userId: string; battleId: string }>();

// Only a successful attack response can register a one-use destination.
export function rememberBattleEntry(cache: QueryClient, userId: string, battleId: string) {
  cache.setQueryData(["mob-access", userId], { id: battleId });
  entries.set(cache, { userId, battleId });
}

export function consumeBattleEntry(cache: QueryClient, userId: string, path: string) {
  const entry = entries.get(cache);
  entries.delete(cache);
  return entry?.userId === userId && path === `/battle/${entry.battleId}` ? { id: entry.battleId } : undefined;
}