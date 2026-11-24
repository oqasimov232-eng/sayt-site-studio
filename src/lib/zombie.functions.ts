import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { ZombieAccess } from "./zombie-access";

export const readZombieAccess = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }): Promise<ZombieAccess> => {
  const db = context.supabase;
  const { error: expiryError } = await db.rpc("zombie_action", { _action: "refresh" });
  if (expiryError) throw new Error(expiryError.message);
  const { data: member, error } = await db.from("zombie_members").select("room_id").eq("user_id", context.userId).eq("active", true).maybeSingle();
  if (error) throw new Error(error.message);
  if (!member) return null;
  const { data: battles, error: battleError } = await db.from("mob_battles").select("id").eq("user_id", context.userId).eq("zombie_room_id", member.room_id);
  if (battleError) throw new Error(battleError.message);
  return { room: member.room_id, battles: battles.map(b => b.id) };
});

export const zombieAction = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ action: z.enum(["create", "join", "accept", "decline", "invite", "start", "attack", "leave", "chat", "box"]), room: z.string().uuid().optional(), name: z.string().trim().min(1).max(40).optional(), capacity: z.union([z.literal(2), z.literal(3), z.literal(4)]).optional(), difficulty: z.enum(["weak", "simple", "strong"]).optional(), target: z.string().uuid().optional(), body: z.string().trim().min(1).max(500).optional(), box: z.number().int().min(1).max(5).optional() }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("zombie_action", { _action: data.action,
      ...(data.room ? { _room: data.room } : {}), ...(data.name ? { _name: data.name } : {}),
      ...(data.capacity ? { _capacity: data.capacity } : {}), ...(data.difficulty ? { _difficulty: data.difficulty } : {}),
      ...(data.target ? { _target: data.target } : {}), ...(data.body ? { _body: data.body } : {}), ...(data.box ? { _box: data.box } : {}) });
    if (error) throw new Error(error.message);
    return result as { room?: string; battle?: string | null; message?: string };
  });

export const readZombie = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const db = context.supabase;
  const { error: expiryError } = await db.rpc("zombie_action", { _action: "refresh" });
  if (expiryError) throw new Error(expiryError.message);
  const [rooms, members, invites] = await Promise.all([
    db.from("zombie_rooms").select("*").order("created_at", { ascending: false }).limit(100),
    db.from("zombie_members").select("*,profiles(id,login,level,side,vip_until)").order("joined_at"),
    db.from("zombie_invites").select("*,profiles!zombie_invites_sender_id_fkey(id,login,level,side)").eq("recipient_id", context.userId).eq("status", "pending"),
  ]);
  if (rooms.error || members.error || invites.error) throw new Error("Qrup məlumatları açılmadı.");
  return { rooms: rooms.data, members: members.data, invites: invites.data };
});

export const readZombieChat = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ room: z.string().uuid() })).handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.from("zombie_chat").select("*,profiles(id,login,level,side,vip_until)").eq("room_id", data.room).order("created_at", { ascending: false }).limit(50);
    if (error) throw new Error("Söhbət açılmadı.");
    return rows;
  });