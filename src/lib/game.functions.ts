import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canUseMessageColor } from "./vip-rules";

export const sendMessage = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ body: z.string().trim().min(1).max(500), color: z.enum(["normal", "red", "green", "blue", "orange"]).default("normal"), clan: z.string().uuid().optional() }))
  .handler(async ({ data, context }) => {
    if (data.color !== "normal") {
      const { data: profile, error: profileError } = await context.supabase.from("profiles").select("vip_until").eq("id", context.userId).single();
      if (profileError || !canUseMessageColor(data.color, profile?.vip_until)) throw new Error("Rəngli yazı yalnız aktiv VIP istifadəçilər üçündür");
    }
    const { data: result, error } = await context.supabase.rpc("send_moderated_chat", { _body: data.body, _color: data.color, ...(data.clan ? { _clan: data.clan } : {}) });
    if (error) throw new Error("Mesaj göndərilmədi. Yenidən cəhd edin.");
    return result as { ok: boolean; message?: string; until?: string };
  });
export const deleteMessage = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("chat_messages").delete().eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error("Mesaj silinmədi.");
    return { ok: true };
  });