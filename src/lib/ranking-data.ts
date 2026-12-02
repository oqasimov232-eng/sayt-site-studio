import { queryOptions } from "@tanstack/react-query";
import { readLeaderboard } from "@/lib/ranking.functions";
import type { RankingKind } from "@/lib/ranking-rules";
import { enemyHonorDay } from "./enemy-honors";

export const leaderboardQuery = (userId: string, kind: RankingKind) => queryOptions({
  queryKey: kind === "enemies" ? ["leaderboard", userId, kind, enemyHonorDay()] : ["leaderboard", userId, kind],
  queryFn: () => readLeaderboard({ data: { kind } }),
  staleTime: kind === "enemies" ? 60_000 : 0,
  refetchInterval: kind === "enemies" ? false : 30000,
});