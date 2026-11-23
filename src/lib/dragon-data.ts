import { queryOptions } from "@tanstack/react-query";
import { readDragon, readDragonPendingRewards } from "./dragon.functions";
import { dragonManualRefresh } from "./dragon-refresh";
export const dragonQuery = (userId: string, group?: string) => queryOptions({ queryKey: ["dragon", userId, group ?? "entry"], queryFn: () => readDragon({ data: { group } }), ...dragonManualRefresh, staleTime: group ? Infinity : 5000, refetchOnMount: !group });
export const dragonPendingRewardsQuery = (userId: string) => queryOptions({ queryKey: ["dragon-rewards", userId], queryFn: () => readDragonPendingRewards(), ...dragonManualRefresh, staleTime: 0 });