import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { DragonData, DragonShotSnapshot } from "./dragon-rules";

export const readDragon = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ group: z.string().uuid().optional() }))
  .handler(async ({ data, context }): Promise<DragonData> => {
    const { data: result, error } = await context.supabase.rpc("dragon_read", data.group ? { _group: data.group } : {});
    if (error) throw new Error("Əjdaha Qalası açılmadı. Yenidən cəhd edin.");
    return result as unknown as DragonData;
  });

export const dragonAction = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ action: z.enum(["create", "join", "shoot", "leave", "chat", "invite", "box", "accept", "decline"]), group: z.string().uuid().optional(), name: z.string().trim().min(1).max(40).optional(), direction: z.number().int().min(0).max(3).optional(), version: z.number().int().min(0).optional(), body: z.string().trim().min(1).max(500).optional(), target: z.string().uuid().optional(), box: z.number().int().min(1).max(5).optional() }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("dragon_action", { _action: data.action,
      ...(data.group ? { _group: data.group } : {}), ...(data.name ? { _name: data.name } : {}),
      ...(data.direction !== undefined ? { _direction: data.direction } : {}), ...(data.version !== undefined ? { _version: data.version } : {}),
      ...(data.body ? { _body: data.body } : {}), ...(data.target ? { _target: data.target } : {}), ...(data.box ? { _box: data.box } : {}) });
    if (error) throw new Error(error.message);
    const response = result as { group?: string; message?: string; snapshot?: DragonData; shot?: DragonShotSnapshot };
    return response;
  });