import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const readGameTime = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(() => Date.now());
export const gameHeartbeat = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input: { idleMs: number }) => {
  if (!Number.isInteger(input.idleMs) || input.idleMs < 0 || input.idleMs >= 600000) throw new Error("Aktivlik müddəti yanlışdır.");
  return input;
}).handler(async ({ context, data }) => {
  const { error } = await context.supabase.rpc("player_activity_heartbeat", { _idle_ms: data.idleMs });
  if (error) throw new Error(error.message);
  return Date.now();
});