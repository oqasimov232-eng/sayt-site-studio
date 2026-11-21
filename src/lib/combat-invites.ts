import { queryOptions } from "@tanstack/react-query";
import { readCombatInvites } from "./combat-invites.functions";
export const combatInvitesQuery = (userId: string, kind: "dragon" | "zombie" | "pvp", room?: string) => queryOptions({
  queryKey: ["combat-invites", userId, kind, room ?? "received"], staleTime: 5000,
  queryFn: () => readCombatInvites({ data: { kind, ...(room ? { room } : {}) } }),
});