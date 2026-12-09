import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type CastleState = { coordinate: number; previous: number | null; mob: string | null; battle: string | null; quest?: { quest: string; gold: number; exp: number }[] };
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
export type BigCastleState = { x: number; y: number; chest: number | null; mob: string | null; message: string | null; lootVisual: { kind: "chest" | "key"; number: number } | null; tiles: (string | null)[][] };
export const readBigCastle = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.from("player_big_castle").select("x,y,chest,encounter_mob,message,loot_visual").eq("user_id", context.userId).maybeSingle();
  if (error) throw new Error("Qala məlumatları açılmadı.");
  const x = data?.x ?? 1, y = data?.y ?? 1;
  const { data: t } = await context.supabase.rpc("big_castle_tiles", { _x: x, _y: y });
  const tiles = (t as (string | null)[][] | null) ?? [];
  return { x, y, chest: data?.chest ?? null, mob: data?.encounter_mob ?? null, message: data?.message ?? null, lootVisual: data?.loot_visual ?? null, tiles } as BigCastleState;
});
export const bigCastleAction = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ action: z.enum(["enter", "up", "down", "left", "right", "search", "search_up", "search_down", "search_left", "search_right", "change", "attack"]) }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("castle_big_action", { _action: data.action });
    if (error) throw new Error(error.message);
    return result as { battle: string | null; wait_seconds?: number };
  });
