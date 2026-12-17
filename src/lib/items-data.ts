import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { enhancedStat } from "./consumable-rules";

export type GameItem = Database["public"]["Tables"]["game_items"]["Row"];
export type OwnedItem = { id: string; equipped: boolean; bound_to?: string | null; price_paid: number; sell_percent?: number; created_at?: string; bagged_at?: string | null; rarity: string; stats: Record<string, number> | null; enhancement_pct?: number; enhancement_count?: number; enhancement_steps?: number[]; item: GameItem };
export function ownedStat(o: OwnedItem, key: (typeof statKeys)[number]) { const base = o.stats?.[key] ?? o.item[key] ?? 0; return ["damage_min", "damage_max", "hp", "defense"].includes(key) ? enhancedStat(base, o.enhancement_pct ?? 0, o.enhancement_steps) : base; }
export const enhancementLabel = (pct?: number) => pct ? ` (+${pct}%)` : "";
export const rarityText = (r?: string) => (r === "green" ? "rarity-text-green" : r === "blue" ? "rarity-text-blue" : "");
export const rarityLabel = (r?: string) => (r === "green" ? "Yaşıl" : r === "blue" ? "Göy" : "");
export const rarityClass = (r?: string) => (r === "green" ? "rarity-green" : r === "blue" ? "rarity-blue" : "");

export const itemSlots = [
  { slot: "helmet", label: "Dəbilqə", z: 5 },
  { slot: "armor", label: "Zireh", z: 3 },
  { slot: "sword", label: "Silah", z: 6 },
  { slot: "amulet", label: "Amulet", z: 0 },
  { slot: "ring", label: "Üzük", z: 0 },
  { slot: "belt", label: "Kəmər", z: 4 },
  { slot: "gloves", label: "Əlcək", z: 4 },
  { slot: "boots", label: "Ayaqqabı", z: 2 },
] as const;
export type ItemSlot = (typeof itemSlots)[number]["slot"];
export const slotInfo = (s: string) => itemSlots.find((x) => x.slot === s) ?? itemSlots[0];
export const hasBodyLayer = (s: string) => slotInfo(s).z > 0;

/** Shop visibility window: player level -1 .. +1 */
export function shopLevels(level: number) {
  return [level - 1, level, level + 1].filter((l) => l >= 1);
}
export const sellPrice = (paid: number, percent = 50) => Math.floor(paid * percent / 100);
export const bagCapacity = 24;

export const statKeys = ["damage_min", "damage_max", "hp", "defense", "crit", "anti_crit", "dodge", "anti_dodge"] as const;
export type TacticalKey = "crit" | "anti_crit" | "dodge" | "anti_dodge";
export const tacticalKeys: TacticalKey[] = ["crit", "anti_crit", "dodge", "anti_dodge"];
/** Rolled percent for one tactical param, stored by roll_item_stats under stats.pct. */
export function statPctOf(stats: Record<string, unknown> | null, key: TacticalKey): number {
  const pct = (stats as { pct?: Record<string, unknown> } | null)?.pct;
  const v = pct?.[key];
  return typeof v === "number" && v > 0 ? v : 0;
}
/** Sum of positive rolled percents across equipped items, shown on the warrior profile. */
export function equippedPct(equipped: OwnedItem[]): Record<TacticalKey, number> {
  const out: Record<TacticalKey, number> = { crit: 0, anti_crit: 0, dodge: 0, anti_dodge: 0 };
  for (const o of equipped) for (const k of tacticalKeys) { const v = statPctOf(o.stats, k); if (v > 0) out[k] += v; }
  return out;
}
export function bonusHealthOf(stats: Record<string, unknown> | null): number {
  const value = stats?.["bonus_health"];
  return typeof value === "number" && value > 0 ? value : 0;
}
export function applyTacticalPercent(flat: number, pct: number): number {
  return Math.round(flat * (1 + Math.max(0, pct) / 100));
}
export function totalStats<T extends Record<(typeof statKeys)[number], number>>(base: T, equipped: OwnedItem[]) {
  const out = { ...base };
  for (const o of equipped) for (const k of statKeys) out[k] = (out[k] as number) + ownedStat(o, k);
  out.hp += equipped.reduce((sum, o) => sum + bonusHealthOf(o.stats), 0);
  const pct = equippedPct(equipped);
  for (const k of tacticalKeys) out[k] = applyTacticalPercent(out[k], pct[k]);
  return out;
}

export const shopItemsQuery = (level: number) => queryOptions({
  queryKey: ["shop", level], staleTime: 60_000,
  queryFn: async () => {
    const { data, error } = await supabase.from("game_items").select("id,name,level,price_gold,slot").eq("in_shop", true).eq("level", level).order("slot").order("price_gold");
    if (error) throw error;
    return data;
  },
});
export const allItemsQuery = queryOptions({
  queryKey: ["items-all"],
  queryFn: async () => {
    const { data, error } = await supabase.from("game_items").select("*").order("level").order("slot");
    if (error) throw error;
    return data;
  },
});
// Whole-bag lists never carry body layers (megabytes for a large bag); only equippedItemsQuery reads them.
export const ownedItemsQuery = (userId: string) => queryOptions({
  queryKey: ["owned", userId],
  queryFn: async () => {
    await supabase.rpc("auction_settle_expired");
    const { data, error } = await supabase.from("player_items").select("id,created_at,bagged_at,equipped,bound_to,price_paid,sell_percent,rarity,stats,enhancement_pct,enhancement_count,enhancement_steps,item:game_items(id,name,slot,level,price_gold,damage_min,damage_max,hp,defense,crit,anti_crit,dodge,anti_dodge,icon_url,in_shop,created_at)").eq("user_id", userId).eq("on_auction", false).order("bagged_at", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).filter((r) => r.item) as unknown as OwnedItem[];
  },
});
// The bag list shows only names and icons; body layers (megabytes per bag) stay out of it.
export type BagItem = Pick<OwnedItem, "id" | "equipped" | "bound_to" | "price_paid" | "sell_percent" | "created_at" | "bagged_at" | "rarity" | "enhancement_pct"> & { item: Pick<GameItem, "id" | "name" | "slot" | "icon_url"> };
export const bagItemsQuery = (userId: string) => queryOptions({
  queryKey: ["owned", userId, "bag"],
  queryFn: async () => {
    await supabase.rpc("auction_settle_expired");
    const { data, error } = await supabase.from("player_items").select("id,created_at,bagged_at,equipped,bound_to,price_paid,sell_percent,rarity,enhancement_pct,item:game_items(id,name,slot,icon_url)").eq("user_id", userId).eq("on_auction", false).order("bagged_at", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).filter((r) => r.item) as unknown as BagItem[];
  },
});
// Character views need only the eight worn rows, never the private bag or auction settlement.
export const equippedItemsQuery = (userId: string) => queryOptions({
  queryKey: ["owned", userId, "equipped"],
  queryFn: async () => {
    const { data, error } = await supabase.from("player_items").select("id,equipped,bound_to,price_paid,rarity,stats,enhancement_pct,enhancement_count,enhancement_steps,item:game_items(*)").eq("user_id", userId).eq("equipped", true).eq("on_auction", false);
    if (error) throw error;
    return (data ?? []).filter(r => r.item) as unknown as OwnedItem[];
  },
});
export const isAdminQuery = (userId: string) => queryOptions({
  queryKey: ["is-admin", userId],
  queryFn: async () => {
    const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId).eq("role", "admin");
    return (data ?? []).length > 0;
  },
});
