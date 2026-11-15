import type { QueryClient } from "@tanstack/react-query";

export async function refreshBattle(cache: QueryClient, battleId: string, userId: string) {
  // Only the next round blocks another hit; secondary values refresh independently.
  void cache.invalidateQueries({ queryKey: ["profile", userId] }).catch(() => {});
  void cache.invalidateQueries({ queryKey: ["arena"] }).catch(() => {});
  void cache.invalidateQueries({ queryKey: ["mob-access", userId], refetchType: "none" });
  await cache.invalidateQueries({ queryKey: ["battle", battleId] });
}