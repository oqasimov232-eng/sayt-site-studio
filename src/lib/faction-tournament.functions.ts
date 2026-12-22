import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type FactionPlayer = { id: string; login: string; level: number; side: string; vip_until: string | null; entered: boolean };
export type FactionState = {
  server_now: string; event_at: string; enter_until: string; ticket: boolean; entered: boolean;
  sales_open: boolean; active_seconds: number; active_battle: string | null; running: string | null;
  last: { event_at: string; winner_side: string | null } | null; players: FactionPlayer[];
};
export const readFactionTournament = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("faction_tour_read");
    if (error) throw new Error(error.message);
    return data as unknown as FactionState;
  });
export const actFactionTournament = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ action: z.enum(["buy", "enter"]) }))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc(data.action === "buy" ? "faction_tour_buy" : "faction_tour_enter");
    if (result.error) throw new Error(result.error.message);
  });