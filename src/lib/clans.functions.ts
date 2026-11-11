import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { clanCreateSchema, clanActionSchema, emblemSchema } from "./clan-rules";
export const createClan = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(clanCreateSchema).handler(async ({ data, context }) => {
  const { data: id, error } = await context.supabase.rpc("buy_clan", { _name: data.name, _about: data.about });
  if (error) throw new Error(error.code === "23505" ? "Bu klan adı artıq mövcuddur" : error.message);
  if (!id) throw new Error("Klan yaradılmadı");
  return id;
});
export const clanAction = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(clanActionSchema).handler(async ({ data, context }) => {
  const { error } = await context.supabase.rpc("clan_action", { _clan: data.clan, _action: data.action, ...(data.target ? { _target: data.target } : {}), ...(data.amount !== undefined ? { _amount: data.amount } : {}), ...(data.text !== undefined ? { _text: data.text } : {}) });
  if (error) throw new Error(error.message);
  return { ok: true };
});
export const saveClanEmblem = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(emblemSchema).handler(async ({ data, context }) => {
  const { data: admin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (roleError || !admin) throw new Error("Yalnız administrator üçün");
  const { id, ...row } = data;
  const { error } = id ? await context.supabase.from("clan_emblems").update(row).eq("id", id) : await context.supabase.from("clan_emblems").insert(row);
  if (error) throw new Error("Znak yadda saxlanılmadı");
  return { ok: true };
});
export const retireClanEmblem = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ id: z.string().uuid() })).handler(async ({ data, context }) => {
  const { data: admin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (roleError || !admin) throw new Error("Yalnız administrator üçün");
  const { error } = await context.supabase.from("clan_emblems").update({ active: false }).eq("id", data.id);
  if (error) throw new Error("Znak silinmədi");
  return { ok: true };
});