import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export type LotteryPlayer = { id: string; login: string; level: number; side: string; vip_until: string | null; tickets: number };
export type LotteryRound = { id: string; number: number; fund: number; started_at: string; closes_at: string };
export type LotteryResult = LotteryRound & { winner_id: string; login: string; level: number; side: string; vip_until: string | null; prize: number; burned: number; fee_pct: number; winner_tickets: number; ticket_count: number; participants: number; finished_at: string; winning_ticket: number };
export type LotteryState = { round: LotteryRound; server_now: string; total: number; participants: number; mine: number; fee_pct: number; players: LotteryPlayer[]; history: LotteryResult[]; history_count: number; page: number };
export const readLottery = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ page: z.number().int().min(1).max(100000) }))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("lottery_read", { _page: data.page });
    if (result.error) throw new Error(result.error.message);
    return result.data as unknown as LotteryState;
  });
export const buyLottery = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ round: z.string().uuid(), quantity: z.number().int().min(1).max(5), request: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("lottery_buy", { _round: data.round, _quantity: data.quantity, _request: data.request });
    if (result.error) throw new Error(result.error.message);
    return readSnapshot();
    async function readSnapshot() {
      const snapshot = await context.supabase.rpc("lottery_read", { _page: 1 });
      if (snapshot.error) throw new Error(snapshot.error.message);
      return snapshot.data as unknown as LotteryState;
    }
  });