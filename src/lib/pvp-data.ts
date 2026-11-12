import { queryOptions } from "@tanstack/react-query";
import { readPvp, readShield, readPvpArena } from "./pvp.functions";
export const pvpArenaQuery = queryOptions({ queryKey: ["pvp-arena"], queryFn: () => readPvpArena(), staleTime: 0, refetchInterval: 5000 });
export const pvpQuery = (user: string, battle?: string) => queryOptions({
  queryKey: ["pvp", user, battle ?? "access"], queryFn: () => readPvp({ data: battle ? { battle } : {} }), staleTime: 0, refetchInterval: 3000, retry: 1,
});
export const shieldQuery = (target: string) => queryOptions({
  queryKey: ["shield", target], queryFn: () => readShield({ data: { target } }), staleTime: 0, refetchInterval: 5000,
});