import { queryOptions } from "@tanstack/react-query";
import { readGroups } from "./group-battles.functions";
export const groupsQuery = (user: string, room?: string) => queryOptions({
  queryKey: ["groups", user, room ?? "list"], queryFn: () => readGroups({ data: room ? { room } : {} }), staleTime: 0, refetchInterval: 3000,
});
