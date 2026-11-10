import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type CastleState = { coordinate: number; previous: number | null; mob: string | null; battle: string | null };
export const readLightCastle = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.from("player_castles").select("coordinate,previous_coordinate,encounter_mob").eq("user_id", context.userId).maybeSingle();
  if (error) throw new Error("Qala məlumatları açılmadı.");
  return { coordinate: data?.coordinate ?? 1, previous: data?.previous_coordinate ?? null, mob: data?.encounter_mob ?? null, battle: null } as CastleState;
});
export const lightCastleAction = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ action: z.enum(["enter", "forward", "back", "change", "attack"]) }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("castle_light_action", { _action: data.action });
    if (error) throw new Error(error.message);
    return result as CastleState;
  });