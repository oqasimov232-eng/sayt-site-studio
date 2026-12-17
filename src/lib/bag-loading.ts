import type { QueryClient } from "@tanstack/react-query";
import { profileQuery } from "./game-data";
import { ownedItemsQuery } from "./items-data";
import { ownedConsumablesQuery, potionEffectsQuery } from "./consumables-data";
import { bagUpgradeQuery } from "./bag-upgrades-data";
import { bagItemCountQuery, bagStoneCountQuery, bagPotionCountQuery } from "./menu-counts";

/** Only the shared header blocks entry; counts and auction settlement stay behind the page. */
export async function loadBagPage(cache: QueryClient, userId: string, view?: "items" | "potions") {
  void cache.prefetchQuery(bagUpgradeQuery(userId));
  if (view) {
    void cache.prefetchQuery(ownedItemsQuery(userId));
    void cache.prefetchQuery(ownedConsumablesQuery(userId));
    if (view === "potions") void cache.prefetchQuery(potionEffectsQuery(userId));
  } else {
    void cache.prefetchQuery(bagItemCountQuery(userId));
    void cache.prefetchQuery(bagStoneCountQuery(userId));
    void cache.prefetchQuery(bagPotionCountQuery(userId));
  }
  await cache.ensureQueryData(profileQuery(userId));
}