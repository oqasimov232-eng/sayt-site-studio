import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const readGameTime = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(() => Date.now());
export const gameHeartbeat = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { error } = await context.supabase.rpc("player_heartbeat");
  if (error) throw new Error(error.message);
  return Date.now();
});