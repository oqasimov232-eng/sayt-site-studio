import { queryOptions } from "@tanstack/react-query";
import { readFactionTournament } from "./faction-tournament.functions";
export const factionTournamentQuery = (userId: string) => queryOptions({
  queryKey: ["faction-tournament", userId], queryFn: () => readFactionTournament(), staleTime: 0,
});