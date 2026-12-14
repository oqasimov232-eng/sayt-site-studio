import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { communicationBanSchema, isProfileViolation } from "./moderation-rules";
import { canModerate } from "./staff-rules";

export const giveCommunicationBan = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(communicationBanSchema).handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("admin_communication_ban", { _player: data.player, _scope: data.scope, _seconds: data.seconds, _reason: data.reason });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
export const unblockFlood = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ player: z.string().uuid() })).handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("admin_flood_unblock", { _player: data.player });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
export const revokeCommunicationBan = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() })).handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("admin_revoke_communication_ban", { _id: data.id });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
export const readStaffBans = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const db = context.supabase;
  const { data: roles } = await db.from("user_roles").select("role").eq("user_id", context.userId);
  if (!canModerate((roles ?? []).map(r => String(r.role)))) throw new Error("Yalnız idarə heyəti");
  const { data: bans, error } = await db.from("communication_bans").select("id,user_id,scope,duration_seconds,reason,created_by,created_at,until_at")
    .is("revoked_at", null).gt("until_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error("Banlar açılmadı");
  const ids = [...new Set((bans ?? []).flatMap(b => b.created_by ? [b.user_id, b.created_by] : [b.user_id]))];
  const people = ids.length ? await db.from("profiles").select("id,login,side,level").in("id", ids) : { data: [], error: null };
  if (people.error) throw new Error("Banlar açılmadı");
  const byId = new Map((people.data ?? []).map(p => [p.id, p]));
  return { rows: (bans ?? []).map(b => ({ ...b, player: byId.get(b.user_id) ?? null, by: b.created_by ? byId.get(b.created_by)?.login ?? null : null })), serverNow: Date.now() };
});
export const clearGeneralChat = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { error } = await context.supabase.rpc("admin_clear_general_chat");
  if (error) throw new Error(error.message);
  return { ok: true };
});
export const readPlayerViolations = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ player: z.string().uuid() })).handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.from("communication_bans").select("id,scope,duration_seconds,reason,created_at,until_at,revoked_at").eq("user_id", data.player).order("created_at", { ascending: false });
    if (error) throw new Error("Qayda pozuntuları açılmadı");
    return { rows: (rows ?? []).filter(isProfileViolation), serverNow: Date.now() };
  });

export const moderationAction = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ action: z.enum(["delete", "ban", "unban", "approve", "reject"]), id: z.string().uuid(), channel: z.enum(["chat_messages", "clan_chat_messages", "zombie_chat"]).default("chat_messages") }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("admin_moderation_action", { _action: data.action, _id: data.id, _channel: data.channel });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
export const readModeration = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const db = context.supabase;
  const { data: admin, error } = await db.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (error || !admin) throw new Error("Yalnız administrator");
  const floods = await db.from("flood_violations").select("id,user_id,ip,level,created_at,blocked_until").order("created_at", { ascending: false }).limit(100);
  const bots = await db.from("bot_suspicions").select("id,user_id,note,created_at").order("created_at", { ascending: false }).limit(100);
  const [players, bans, events, topics, chat, clanChat, zombieChat] = await Promise.all([
    db.from("profiles").select("id,login,side,level").order("login"),
    db.from("communication_bans").select("*"),
    db.from("moderation_events").select("*").order("created_at", { ascending: false }).limit(100),
    db.from("forum_topics").select("*").eq("approval_status", "pending").order("created_at"),
    db.from("chat_messages").select("id,user_id,body,created_at").order("created_at", { ascending: false }).limit(100),
    db.from("clan_chat_messages").select("id,user_id,body,created_at").order("created_at", { ascending: false }).limit(100),
    db.from("zombie_chat").select("id,user_id,body,created_at").order("created_at", { ascending: false }).limit(100),
  ]);
  if ([players,bans,events,topics,chat,clanChat,zombieChat,floods,bots].some(r => r.error)) throw new Error("Nəzarət məlumatları açılmadı");
  return { bots: bots.data ?? [], floods: (floods.data ?? []).map(f => ({ ...f, ip: f.ip == null ? null : String(f.ip) })), players: players.data ?? [], bans: bans.data ?? [], events: events.data ?? [], topics: topics.data ?? [], messages: [...(chat.data ?? []).map(m => ({ ...m, channel: "chat_messages" as const })), ...(clanChat.data ?? []).map(m => ({ ...m, channel: "clan_chat_messages" as const })), ...(zombieChat.data ?? []).map(m => ({ ...m, channel: "zombie_chat" as const }))].sort((a,b) => b.created_at.localeCompare(a.created_at)), serverNow: Date.now() };
});
export const reviewMail = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ player: z.string().uuid() })).handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("admin_review_mail", { _player: data.player });
    if (error) throw new Error(error.message);
    return result as unknown as { id: string; body: string; created_at: string; sender: string; recipient: string }[];
  });

export const readBattleMessages = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ group: z.boolean(), page: z.number().int().min(0).max(100000) }))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const { data: admin, error: roleError } = await db.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (roleError || !admin) throw new Error("Yalnız administrator");
    const { data: rows, error } = await db.from("pvp_chat_messages")
      .select("id,user_id,battle_id,body,created_at,pvp_battles!inner(is_group)")
      .eq("pvp_battles.is_group", data.group)
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(data.page * 30, data.page * 30 + 30);
    if (error) throw new Error("Döyüş mesajları açılmadı");
    return { rows: (rows ?? []).slice(0, 30), hasMore: (rows?.length ?? 0) > 30 };
  });