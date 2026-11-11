import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { VipCastleState } from "./vip-castle-rules";

export const vipCastleAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ action: z.enum(["read", "start", "claim"]) }))
  .handler(async ({ data, context }): Promise<VipCastleState> => {
    const { data: result, error } = await context.supabase.rpc("vip_castle_action", { _action: data.action });
    if (error) throw new Error(error.message);
    return result as unknown as VipCastleState;
  });