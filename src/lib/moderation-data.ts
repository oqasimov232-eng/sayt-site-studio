import { queryOptions } from "@tanstack/react-query";
import { readModeration, readPlayerViolations } from "./moderation.functions";
export const moderationQuery = (id: string) => queryOptions({ queryKey: ["moderation", id], queryFn: () => readModeration(), refetchInterval: 15000 });
export const violationsQuery = (id: string) => queryOptions({ queryKey: ["violations", id], queryFn: () => readPlayerViolations({ data: { player: id } }), refetchInterval: 15000 });