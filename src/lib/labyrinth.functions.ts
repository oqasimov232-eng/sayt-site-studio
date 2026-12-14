import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { LabyrinthLog, LabyrinthState } from "@/lib/labyrinth-data";

/** Every labyrinth read and step goes through the caller-locked SQL action; nothing is decided in the browser. */
export const labyrinthAction = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    action: z.enum(["read", "enter", "chest", "fight", "exit", "leave", "tick"]),
    idx: z.number().int().min(-1).max(60).optional(),
    pos: z.number().int().min(0).max(2600).optional(),
    dir: z.number().int().min(0).max(3).optional(),
    kind: z.number().int().min(0).max(3).optional(),
  }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("labyrinth_action", {
      _action: data.action,
      ...(data.idx !== undefined ? { _idx: data.idx } : {}),
      ...(data.pos !== undefined ? { _pos: data.pos } : {}),
      ...(data.dir !== undefined ? { _dir: data.dir } : {}),
      ...(data.kind !== undefined ? { _kind: data.kind } : {}),
    });
    if (error) throw new Error(error.message);
    return result as unknown as LabyrinthState;
  });

/** Prize journal; the SQL function itself refuses every caller who is not an administrator. */
export const readLabyrinthLog = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ page: z.number().int().min(0).max(100000) }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("admin_labyrinth_log", { _page: data.page });
    if (error) throw new Error(error.message);
    return result as unknown as LabyrinthLog;
  });
