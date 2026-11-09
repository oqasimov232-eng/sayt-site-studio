import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { visualProductSchema, giftSendSchema } from "./visual-product-rules";

export const saveVisualProduct = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(visualProductSchema).handler(async ({ data, context }) => {
  const { data: admin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (roleError || !admin) throw new Error("Yalnız administrator üçün");
  const { id, ...row } = data;
  const { error } = id ? await context.supabase.from("game_visual_products").update(row).eq("id", id).eq("kind", row.kind) : await context.supabase.from("game_visual_products").insert(row);
  if (error) throw new Error("Yadda saxlanılmadı");
  return { ok: true };
});
// Retire catalog entries instead of deleting gifts or active purchased avatars.
export const retireVisualProduct = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ id: z.string().uuid() })).handler(async ({ data, context }) => {
  const { data: admin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (roleError || !admin) throw new Error("Yalnız administrator üçün");
  const { error } = await context.supabase.from("game_visual_products").update({ in_shop: false }).eq("id", data.id);
  if (error) throw new Error("Silinmədi");
  return { ok: true };
});
export const sendGift = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(giftSendSchema).handler(async ({ data, context }) => {
  const { data: id, error } = await context.supabase.rpc("send_gift", { _gift_id: data.gift_id, _target_login: data.target_login, _note: data.note });
  if (error) throw new Error(error.message);
  return id;
});