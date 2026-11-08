import { queryOptions } from "@tanstack/react-query";
import { readLeaderboard } from "@/lib/ranking.functions";
import type { RankingKind } from "@/lib/ranking-rules";

export const leaderboardQuery = (userId: string, kind: RankingKind) => queryOptions({
  queryKey: ["leaderboard", userId, kind],
  queryFn: () => readLeaderboard({ data: { kind } }),
  staleTime: 0,
  refetchInterval: 30000,
});