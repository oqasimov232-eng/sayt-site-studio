import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Deploy } from "@/lib/arena-sim";

export type ArenaSnapshot = { status: "waiting" | "active" | "finished" | "gone"; side?: 0 | 1; elapsed?: number | null; names?: (string | null)[]; winner?: 0 | 1 | 2 | null; watch?: boolean; tour?: boolean; deploys?: Deploy[] };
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
  .inputValidator(z.object({ match: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { settleArenaMatch } = await import("@/lib/arena.server");
    return settleArenaMatch(data.match, context.userId);
  });
export const arenaLeave = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ match: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("arena_leave", { _match: data.match });
    if (error) throw new Error(error.message);
    return true;
  });

export type ArenaTour = {
  now: number; starts: number; join_until: number; status: "none" | "joining" | "running" | "finished"; round: number; count: number; alive: number;
  joined: boolean; me_alive: boolean; players: string[]; champion: string | null; my_match: string | null;
  matches: { id: string; a: string | null; b: string | null; done: boolean; winner: 0 | 1 | null; stale: boolean }[];
  prize: string | null; boxes: { box: number; reward_name: string }[];
};
export const arenaTour = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const read = async () => {
    const { data, error } = await context.supabase.rpc("arena_tour_read");
    if (error || !data) throw new Error(error?.message ?? "Turnir açılmadı.");
    return data as ArenaTour;
  };
  let tour = await read();
  // Battles nobody closed (both players left) are replayed here so the next round can start.
  const stale = tour.matches.filter((m) => m.stale);
  if (stale.length) {
    const { settleArenaMatch } = await import("@/lib/arena.server");
    await Promise.all(stale.map((m) => settleArenaMatch(m.id)));
    tour = await read();
  }
  return tour;
});
export const arenaTourJoin = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { error } = await context.supabase.rpc("arena_tour_join");
  if (error) throw new Error(error.message);
  return true;
});
export const arenaTourBox = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ box: z.number().int().min(1).max(5) }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("arena_tour_box", { _box: data.box });
    if (error) throw new Error(error.message);
    return (result as { message: string }).message;
  });
