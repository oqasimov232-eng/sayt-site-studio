import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const readConsumables = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.from("game_consumables").select("*").order("price_brilliant");
  if (error) throw new Error(error.message); return data ?? [];
});
export const readOwnedConsumables = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await context.supabase.rpc("auction_settle_expired");
  const { data, error } = await context.supabase.from("player_consumables").select("*,item:game_consumables(*)").eq("user_id", context.userId).eq("on_auction", false).order("created_at", { ascending: false });
  if (error) throw new Error(error.message); return data ?? [];
});
export const readPotionEffects = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ userId: z.string().uuid() })).handler(async ({ data, context }) => {
  const { data: effects, error } = await context.supabase.from("player_potion_effects").select("*").eq("user_id", data.userId);
  if (error) throw new Error(error.message); return effects ?? [];
});
const idInput = z.object({ id: z.string().uuid() });
export const purchaseConsumable = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(idInput).handler(async ({ data, context }) => {
  const { error } = await context.supabase.rpc("buy_consumable", { _id: data.id }); if (error) throw new Error(error.message); return { ok: true };
});
export const consumePotion = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(idInput).handler(async ({ data, context }) => {
  const { error } = await context.supabase.rpc("drink_potion", { _id: data.id }); if (error) throw new Error(error.message); return { ok: true };
});
export const strengthenItem = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ item: z.string().uuid(), stone: z.string().uuid() })).handler(async ({ data, context }) => {
  const { data: result, error } = await context.supabase.rpc("forge_item", { _item: data.item, _stone: data.stone }); if (error) throw new Error(error.message);
  return result as { success: boolean; added_pct: number; total_pct: number; gold_spent: number };
});
const draftSchema = z.object({ id: z.string().uuid().optional(), kind: z.enum(["stone", "potion"]), name: z.string().trim().min(1).max(60), icon_url: z.string().max(550000).regex(/^data:image\/(png|jpeg|webp|gif);base64,/), potion_stat: z.enum(["damage", "defense", "hp", "heal", "exp"]).nullable(), boost_pct: z.number().int().min(1).max(120), success_pct: z.number().int().min(0).max(100), price_brilliant: z.number().int().min(0).max(100000000), description: z.string().max(1000), affiliation: z.string().max(60), in_shop: z.boolean() }).refine(d => d.kind === "stone" ? d.potion_stat === null : d.potion_stat !== null);
export const strengthenWithItem = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ item: z.string().uuid(), donor: z.string().uuid() }).refine(d => d.item !== d.donor, "İki fərqli əşya seçin")).handler(async ({ data, context }) => {
  const { data: result, error } = await context.supabase.rpc("forge_with_item", { _item: data.item, _donor: data.donor });
  if (error) throw new Error(error.message);
  return result as { success: boolean; added_pct: number; total_pct: number; gold_spent: number };
});
export const saveConsumable = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(draftSchema).handler(async ({ data, context }) => {
  const { data: admin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (roleError || !admin) throw new Error("Yalnız administrator üçün");
  const { id, ...row } = data;
  const { error } = id ? await context.supabase.from("game_consumables").update(row).eq("id", id) : await context.supabase.from("game_consumables").insert(row);
  if (error) throw new Error(error.message); return { ok: true };
});