import { queryOptions } from "@tanstack/react-query";
import { readPvp, readShield } from "./pvp.functions";
export const pvpQuery = (user: string, battle?: string) => queryOptions({
  queryKey: ["pvp", user, battle ?? "access"], queryFn: () => readPvp({ data: battle ? { battle } : {} }), staleTime: 0, refetchInterval: 3000, retry: 1,
});
export const shieldQuery = (target: string) => queryOptions({
  queryKey: ["shield", target], queryFn: () => readShield({ data: { target } }), staleTime: 0, refetchInterval: 15000,
});