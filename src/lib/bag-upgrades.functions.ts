import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { BagStatus } from "./bag-rules";

export const readBagUpgrade = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("bag_upgrade_read");
    if (error) throw new Error(error.message);
    return data as unknown as BagStatus;
  });

export const purchaseBagUpgrade = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ capacity: z.union([z.literal(34), z.literal(50), z.literal(150), z.literal(200)]) }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("buy_bag_upgrade", { _capacity: data.capacity });
    if (error) throw new Error(error.message);
    return result as unknown as BagStatus;
  });