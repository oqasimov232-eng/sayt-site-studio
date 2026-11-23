import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const sendStones = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ target: z.string().uuid(), catalog: z.string().uuid(), quantity: z.number().int().min(1).max(10000), price: z.number().int().min(0).max(1000000000) }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("stone_transfer_send", { _target: data.target, _catalog: data.catalog, _quantity: data.quantity, _price: data.price });
    if (error) throw new Error(error.message);
    return { ok: true };
  });