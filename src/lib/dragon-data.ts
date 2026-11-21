import { queryOptions } from "@tanstack/react-query";
import { readDragon } from "./dragon.functions";
import { dragonManualRefresh } from "./dragon-refresh";
export const dragonQuery = (userId: string, group?: string) => queryOptions({ queryKey: ["dragon", userId, group ?? "entry"], queryFn: () => readDragon({ data: { group } }), ...dragonManualRefresh, staleTime: group ? Infinity : 5000, refetchOnMount: !group });