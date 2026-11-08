import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { smileySchema } from "@/lib/smiley-rules";

export const saveSmiley = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(smileySchema).handler(async ({ data, context }) => {
  const { data: admin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (roleError || !admin) throw new Error("Yalnız administrator üçün");
  const { id, ...row } = data;
  const { error } = id ? await context.supabase.from("game_smileys").update(row).eq("id", id) : await context.supabase.from("game_smileys").insert(row);
  if (error) throw new Error(error.code === "23505" ? "Bu smaylik kodu artıq mövcuddur" : "Smaylik yadda saxlanılmadı");
  return { ok: true };
});
export const deleteSmiley = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ id: z.string().uuid() })).handler(async ({ data, context }) => {
  const { data: admin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (roleError || !admin) throw new Error("Yalnız administrator üçün");
  const { error } = await context.supabase.from("game_smileys").delete().eq("id", data.id);
  if (error) throw new Error("Smaylik silinmədi");
  return { ok: true };
});