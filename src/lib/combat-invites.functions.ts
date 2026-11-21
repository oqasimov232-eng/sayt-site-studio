import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export type CombatInvite = { id: string; recipient_id: string; status: string; group_id?: string; group_name?: string; login?: string };
export const readCombatInvites = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ kind: z.enum(["dragon", "zombie", "pvp"]), room: z.string().uuid().optional() }))
  .handler(async ({ data, context }): Promise<CombatInvite[]> => {
    const rpc = context.supabase.rpc.bind(context.supabase) as unknown as (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
    const result = await rpc("combat_invites_read", { _kind: data.kind, ...(data.room ? { _room: data.room } : {}) });
    if (result.error) throw new Error(result.error.message);
    return result.data as CombatInvite[];
  });