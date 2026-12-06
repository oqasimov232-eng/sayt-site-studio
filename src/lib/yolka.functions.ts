import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type YolkaPlayer = { user_id: string; login: string; level: number; side: string; vip_until: string | null; points: number };
export type YolkaState = { ended: boolean; settled: boolean; top: YolkaPlayer[]; counts: number[]; points: number; place: number | null };

export const readYolka = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.rpc("yolka_read");
  if (error) throw new Error("Yolka açılmadı.");
  return data as unknown as YolkaState;
});
export const giveYolka = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.rpc("yolka_give");
  if (error) throw new Error(error.message);
  return data as unknown as YolkaState;
});
