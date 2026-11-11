import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canUseMessageColor } from "./vip-rules";

export const sendMessage = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ body: z.string().trim().min(1).max(500), color: z.enum(["normal", "red", "green", "blue", "orange"]).default("normal"), clan: z.string().uuid().optional() }))
  .handler(async ({ data, context }) => {
    const { data: profile, error: profileError } = await context.supabase.from("profiles").select("vip_until").eq("id", context.userId).single();
    if (profileError || !canUseMessageColor(data.color, profile?.vip_until)) throw new Error("Rəngli yazı yalnız aktiv VIP istifadəçilər üçündür");
    const { error } = data.clan
      ? await context.supabase.from("clan_chat_messages").insert({ clan_id: data.clan, user_id: context.userId, body: data.body, message_color: data.color })
      : await context.supabase.from("chat_messages").insert({ user_id: context.userId, body: data.body, message_color: data.color });
    if (error) throw new Error("Mesaj göndərilmədi. Yenidən cəhd edin.");
    return { ok: true };
  });
export const deleteMessage = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("chat_messages").delete().eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error("Mesaj silinmədi.");
    return { ok: true };
  });