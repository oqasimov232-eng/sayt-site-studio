import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const sendMessage = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ body: z.string().trim().min(1).max(500) }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("chat_messages").insert({ user_id: context.userId, body: data.body });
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