import { queryOptions } from "@tanstack/react-query";
import { readDragon } from "./dragon.functions";
export const dragonQuery = (userId: string, group?: string) => queryOptions({ queryKey: ["dragon", userId, group ?? "entry"], queryFn: () => readDragon({ data: { group } }), refetchInterval: 5000 });