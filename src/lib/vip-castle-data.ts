import { queryOptions } from "@tanstack/react-query";
import { vipCastleAction } from "./vip-castle.functions";
export const vipCastleQuery = (userId: string) => queryOptions({
  queryKey: ["vip-castle", userId],
  queryFn: () => vipCastleAction({ data: { action: "read" } }),
  refetchInterval: 60000,
});