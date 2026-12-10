import { queryOptions } from "@tanstack/react-query";
import { readDailyQuests } from "@/lib/daily-quests.functions";
/** One shared read for the quest list and the per-quest completer page. */
export const questsQuery = (id: string) => queryOptions({ queryKey: ["daily-quests", id], queryFn: () => readDailyQuests(), staleTime: 0 });
