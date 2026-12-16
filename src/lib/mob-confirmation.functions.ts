import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const mobConfirmationResponseSchema = z.object({
  required: z.boolean(),
  id: z.string().uuid().optional(),
  image: z.string().max(4000).optional(),
  choices: z.array(z.number().int()).optional(),
  retry_seconds: z.number().int().optional(),
  wrong: z.boolean().optional(),
});

export const readMobConfirmation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("read_mob_confirmation");
    if (error) throw new Error(error.message);
    return mobConfirmationResponseSchema.parse(data);
  });

export const answerMobConfirmation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), choice: z.number().int().min(1).max(9) }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("answer_mob_confirmation", {
      _challenge: data.id, _choice: data.choice,
    });
    if (error) throw new Error(error.message);
    return mobConfirmationResponseSchema.parse(result);
  });