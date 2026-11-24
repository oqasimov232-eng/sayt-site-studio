import { queryOptions } from "@tanstack/react-query";
import { readConsumables, readOwnedConsumables, readPotionEffects } from "./consumables.functions";
export const consumablesQuery = queryOptions({ queryKey: ["consumables"], staleTime: 600_000, queryFn: () => readConsumables() });
export const ownedConsumablesQuery = (userId: string) => queryOptions({ queryKey: ["consumables-owned", userId], queryFn: () => readOwnedConsumables() });
export const potionEffectsQuery = (userId: string) => queryOptions({ queryKey: ["potion-effects", userId], queryFn: () => readPotionEffects({ data: { userId } }), refetchInterval: 30000 });
export type Consumable = Awaited<ReturnType<typeof readConsumables>>[number];