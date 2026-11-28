import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { ArenaEntry, PvpData, ShieldData, PvpArenaBattle, PvpWatchData } from "./pvp-rules";

type PvpRpc = (name: "arena_read" | "duel_action" | "pvp_read" | "pvp_action" | "shield_status" | "shield_action" | "pvp_arena_read" | "pvp_watch_read" | "pvp_assist_join" | "pvp_chat_send", args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
export const readArena = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ArenaEntry[]> => {
    const rpc = context.supabase.rpc.bind(context.supabase) as unknown as PvpRpc;
    const result = await rpc("arena_read", {});
    if (result.error) throw new Error("Arena yüklənmədi. Yenidən cəhd edin.");
    return result.data as ArenaEntry[];
  });
export const readPvpWatch = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ battle: z.string().uuid() }))
  .handler(async ({ data, context }): Promise<PvpWatchData> => {
    const rpc = context.supabase.rpc.bind(context.supabase) as unknown as PvpRpc;
    const result = await rpc("pvp_watch_read", { _battle: data.battle });
    if (result.error) throw new Error(result.error.message);
    return result.data as PvpWatchData;
  });
export const joinPvpAssist = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ battle: z.string().uuid(), target: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const rpc = context.supabase.rpc.bind(context.supabase) as unknown as PvpRpc;
    const result = await rpc("pvp_assist_join", { _battle: data.battle, _target: data.target });
    if (result.error) throw new Error(result.error.message);
    return result.data as { battle: string };
  });
export const sendPvpChat = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ battle: z.string().uuid(), body: z.string().trim().min(1).max(500) }))
  .handler(async ({ data,context }) => {
    const rpc = context.supabase.rpc.bind(context.supabase) as unknown as PvpRpc;
    const result = await rpc("pvp_chat_send", { _battle:data.battle,_body:data.body });
    if(result.error) throw new Error(result.error.message);
    return result.data as { ok:boolean;message:string|null };
  });
export const readPvpArena = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PvpArenaBattle[]> => {
    const rpc = context.supabase.rpc.bind(context.supabase) as unknown as PvpRpc;
    const result = await rpc("pvp_arena_read", {});
    if (result.error) throw new Error("Arena yüklənmədi. Yenidən cəhd edin.");
    return result.data as PvpArenaBattle[];
  });
export const readPvp = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ battle: z.string().uuid().optional() }))
  .handler(async ({ data, context }): Promise<PvpData> => {
    const rpc = context.supabase.rpc.bind(context.supabase) as unknown as PvpRpc;
    const result = await rpc("pvp_read", data.battle ? { _battle: data.battle } : {});
    if (result.error) throw new Error(result.error.message);
    return result.data as PvpData;
  });
export const pvpAction = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ action: z.enum(["start", "hit", "invite", "accept", "decline", "go"]), target: z.string().uuid().optional(), battle: z.string().uuid().optional(), invitation: z.string().uuid().optional(), attack: z.number().int().min(0).max(3).optional(), defend: z.number().int().min(0).max(3).optional(), round: z.number().int().min(1).optional() }))
  .handler(async ({ data, context }) => {
    const rpc = context.supabase.rpc.bind(context.supabase) as unknown as PvpRpc;
    const result = await rpc("pvp_action", { _action: data.action, ...Object.fromEntries(Object.entries(data).filter(([k]) => k !== "action").map(([k,v]) => [`_${k}`,v])) });
    if (result.error) throw new Error(result.error.message);
    return result.data as { battle: string | null };
  });
export const readShield = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ target: z.string().uuid() }))
  .handler(async ({ data, context }): Promise<ShieldData> => {
    const rpc = context.supabase.rpc.bind(context.supabase) as unknown as PvpRpc;
    const result = await rpc("shield_status", { _target: data.target });
    if (result.error) throw new Error(result.error.message);
    return result.data as ShieldData;
  });
export const shieldAction = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ action: z.enum(["buy", "open"]), value: z.number().int() }))
  .handler(async ({ data, context }) => {
    const rpc = context.supabase.rpc.bind(context.supabase) as unknown as PvpRpc;
    const result = await rpc("shield_action", { _action: data.action, _value: data.value });
    if (result.error) throw new Error(result.error.message);
    return result.data as ShieldData;
  });
export const duelAction = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ action: z.enum(["send", "accept", "decline", "cancel"]), target: z.string().uuid().optional(), request: z.string().uuid().optional() }))
  .handler(async ({ data, context }) => {
    const rpc = context.supabase.rpc.bind(context.supabase) as unknown as PvpRpc;
    const result = await rpc("duel_action", { _action: data.action, ...(data.target ? { _target: data.target } : {}), ...(data.request ? { _request: data.request } : {}) });
    if (result.error) throw new Error(result.error.message);
    return result.data as { battle: string | null; request?: string; status?: string };
  });
