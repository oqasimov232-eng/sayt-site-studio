import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { medalSchema, awardMedalSchema } from "@/lib/medal-rules";

export const saveMedal = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(medalSchema).handler(async ({ data, context }) => {
  const { data: admin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (roleError || !admin) throw new Error("Yalnız administrator üçün");
  const { id, ...row } = data;
  const { error } = id ? await context.supabase.from("game_medals").update(row).eq("id", id) : await context.supabase.from("game_medals").insert(row);
  if (error) throw new Error(error.code === "23505" ? "Bu adda medal artıq mövcuddur" : "Medal yadda saxlanılmadı");
  return { ok: true };
});

export const deleteMedal = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ id: z.string().uuid() })).handler(async ({ data, context }) => {
  const { data: admin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (roleError || !admin) throw new Error("Yalnız administrator üçün");
  const { error } = await context.supabase.from("game_medals").delete().eq("id", data.id);
  if (error) throw new Error("Medal silinmədi");
  return { ok: true };
});

export const awardMedal = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(awardMedalSchema).handler(async ({ data, context }) => {
  const { data: admin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (roleError || !admin) throw new Error("Yalnız administrator üçün");
  const { data: target, error: findError } = await context.supabase.from("profiles").select("id").eq("login", data.nickname).maybeSingle();
  if (findError || !target) throw new Error("Döyüşçü tapılmadı");
  const { error } = await context.supabase.from("player_medals").insert({ user_id: target.id, medal_id: data.medal_id });
  if (error) throw new Error(error.code === "23505" ? "Bu medal həmin döyüşçüyə artıq verilib" : "Medal verilmədi");
  return { ok: true };
});

export const revokeMedal = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ id: z.string().uuid() })).handler(async ({ data, context }) => {
  const { data: admin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (roleError || !admin) throw new Error("Yalnız administrator üçün");
  const { error } = await context.supabase.from("player_medals").delete().eq("id", data.id);
  if (error) throw new Error("Medal geri alınmadı");
  return { ok: true };
});
