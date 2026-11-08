import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const auctionDurations = [
  { hours: 3, label: "3 saat" },
  { hours: 6, label: "6 saat" },
  { hours: 12, label: "12 saat" },
  { hours: 24, label: "1 gün" },
  { hours: 48, label: "2 gün" },
] as const;

export const auctionCategories = [
  { key: "", label: "Bütün eşyalar" },
  { key: "helmet", label: "Dəbilqələr" },
  { key: "armor", label: "Zirehlər" },
  { key: "sword", label: "Silahlar" },
  { key: "amulet", label: "Amuletlər" },
  { key: "belt", label: "Kəmərlər" },
  { key: "gloves", label: "Əlcəklər" },
  { key: "boots", label: "Çəkmələr" },
  { key: "shield", label: "Qalxanlar" },
  { key: "stone", label: "Almazlar" },
  { key: "potion", label: "Məcunlar" },
] as const;

/** Remaining time in Azerbaijani short form, e.g. "2 saat 15 dəq". */
export function timeLeft(expires: string, now = Date.now()) {
  const ms = new Date(expires).getTime() - now;
  if (ms <= 0) return "bitib";
  const m = Math.floor(ms / 60000), h = Math.floor(m / 60);
  return h > 0 ? `${h} saat ${m % 60} dəq` : `${m} dəq`;
}

async function settle() { await supabase.rpc("auction_settle_expired"); }

export const auctionLotsQuery = (category: string) => queryOptions({
  queryKey: ["auction", category],
  queryFn: async () => {
    await settle();
    let q = supabase.from("auction_lots").select("*").eq("status", "active").gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false });
    if (category) q = q.eq("category", category);
    const { data, error } = await q;
    if (error) throw error;
    return data ?? [];
  },
});

export const auctionCountQuery = queryOptions({
  queryKey: ["auction", "count"],
  queryFn: async () => {
    const { count } = await supabase.from("auction_lots").select("id", { count: "exact", head: true }).eq("status", "active").gt("expires_at", new Date().toISOString());
    return count ?? 0;
  },
});

export const auctionLotQuery = (id: string) => queryOptions({
  queryKey: ["auction-lot", id],
  queryFn: async () => {
    await settle();
    const { data: lot, error } = await supabase.from("auction_lots").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!lot) return null;
    const ids = [lot.seller_id, lot.bidder_id].filter(Boolean) as string[];
    const { data: ps } = await supabase.from("profiles").select("id,login").in("id", ids);
    const login = (u?: string | null) => ps?.find((p) => p.id === u)?.login ?? "—";
    let item = null, owned = null;
    if (lot.kind === "item") {
      const [{ data: it }, { data: o }] = await Promise.all([
        supabase.from("game_items").select("*").eq("id", lot.ref_id).maybeSingle(),
        supabase.from("player_items").select("item_no,stats,rarity,enhancement_pct,enhancement_count").eq("id", lot.owned_id).maybeSingle(),
      ]);
      item = it; owned = o;
    }
    let consumable = null;
    if (lot.kind !== "item") { const { data: c } = await supabase.from("game_consumables").select("*").eq("id", lot.ref_id).maybeSingle(); consumable = c; }
    return { lot, seller: login(lot.seller_id), bidder: lot.bidder_id ? login(lot.bidder_id) : "", item, owned, consumable };
  },
});
