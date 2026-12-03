import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Deploy } from "@/lib/arena-sim";

export type ArenaSnapshot = { status: "waiting" | "active" | "finished" | "gone"; side?: 0 | 1; elapsed?: number | null; names?: (string | null)[]; winner?: 0 | 1 | 2 | null; deploys?: Deploy[] };
const card = z.enum(["skeleton", "archer", "knight", "vampire", "golem", "fireball"]);

export const arenaJoin = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.rpc("arena_join");
  if (error || !data) throw new Error(error?.message ?? "Arena açılmadı.");
  return data as string;
});
export const arenaState = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ match: z.string().uuid(), after: z.number().int().min(0) }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("arena_state", { _match: data.match, _after: data.after });
    if (error) throw new Error(error.message);
    return result as ArenaSnapshot;
  });
export const arenaDeploy = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ match: z.string().uuid(), card, lane: z.union([z.literal(0), z.literal(1)]), x: z.number().int().min(50).max(950), y: z.number().int().min(40).max(960) }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("arena_deploy", { _match: data.match, _card: data.card, _lane: data.lane, _x: data.x, _y: data.y });
    if (error) throw new Error(error.message);
    return result as Deploy;
  });
export const arenaFinish = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ match: z.string().uuid(), winner: z.union([z.literal(0), z.literal(1), z.literal(2)]) }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("arena_finish", { _match: data.match, _winner: data.winner });
    if (error) throw new Error(error.message);
    return true;
  });
export const arenaLeave = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ match: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("arena_leave", { _match: data.match });
    if (error) throw new Error(error.message);
    return true;
  });
