import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type GroupMember = { user_id: string; team: number; login: string; side: string; level: number };
export type GroupRoom = { id: string; name: string; capacity: number; min_level: number | null; max_level: number | null; gold: number; mode: "vs" | "mixed"; leader_side: string; status: string; battle_id: string | null; start_at: string; leader: string; leader_id: string; fund: number; members: GroupMember[]; pending_invites?: string[] };
export type GroupData = { server_now: string; mine: string | null; active_battle: string | null; rooms: GroupRoom[] };
type Rpc = (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;

export const readGroups = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ room: z.string().uuid().optional() }))
  .handler(async ({ data, context }): Promise<GroupData> => {
    const rpc = context.supabase.rpc.bind(context.supabase) as unknown as Rpc;
    const r = await rpc("group_battle_read", data.room ? { _room: data.room } : {});
    if (r.error) throw new Error(r.error.message);
    return r.data as GroupData;
  });
export const groupAction = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    action: z.enum(["create", "join", "leave", "invite"]), room: z.string().uuid().optional(), name: z.string().max(30).optional(),
    capacity: z.number().int().optional(), min: z.number().int().nullable().optional(), max: z.number().int().nullable().optional(),
    gold: z.number().int().optional(), mode: z.enum(["vs", "mixed"]).optional(), team: z.number().int().min(0).max(1).optional(), login: z.string().max(40).optional(),
  }))
  .handler(async ({ data, context }) => {
    const rpc = context.supabase.rpc.bind(context.supabase) as unknown as Rpc;
    const r = await rpc("group_battle_action", { _action: data.action, _room: data.room ?? null, _name: data.name ?? null, _capacity: data.capacity ?? null, _min: data.min ?? null, _max: data.max ?? null, _gold: data.gold ?? null, _mode: data.mode ?? null, _team: data.team ?? null, _login: data.login ?? null });
    if (r.error) throw new Error(r.error.message);
    return r.data as { room: string | null };
  });
