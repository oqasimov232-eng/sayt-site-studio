import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

// Share invalidation prefixes with the full inventory, without downloading its images.
export const bagItemCountQuery = (userId: string) => queryOptions({
  queryKey: ["owned", userId, "count"],
  queryFn: async () => {
    await supabase.rpc("auction_settle_expired");
    const { count, error } = await supabase.from("player_items").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("on_auction", false).eq("equipped", false);
    if (error) throw error;
    return count ?? 0;
  },
  // Bag counts must always reflect the latest sale/purchase, never a cached number.
  staleTime: 0,
});

export const bagStoneCountQuery = (userId: string) => queryOptions({
  queryKey: ["consumables-owned", userId, "stones-count"],
  queryFn: async () => {
    await supabase.rpc("auction_settle_expired");
    const { count, error } = await supabase.from("player_consumables").select("id,item:game_consumables!inner(kind)", { count: "exact", head: true }).eq("user_id", userId).eq("on_auction", false).eq("item.kind", "stone");
    if (error) throw error;
    return count ?? 0;
  },
  staleTime: 0,
});

export const bagPotionCountQuery = (userId: string) => queryOptions({
  queryKey: ["consumables-owned", userId, "potions-count"],
  queryFn: async () => {
    await supabase.rpc("auction_settle_expired");
    const { count, error } = await supabase.from("player_consumables").select("id,item:game_consumables!inner(kind)", { count: "exact", head: true }).eq("user_id", userId).eq("on_auction", false).eq("item.kind", "potion");
    if (error) throw error;
    return count ?? 0;
  },
  staleTime: 0,
});