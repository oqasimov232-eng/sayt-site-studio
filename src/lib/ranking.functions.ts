import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { rankingKinds } from "@/lib/ranking-rules";

export const readLeaderboard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ kind: z.enum(rankingKinds) }))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("player_leaderboard", { _kind: data.kind });
    if (error) throw new Error("Reytinq yüklənmədi. Yenidən cəhd edin.");
    return rows ?? [];
  });