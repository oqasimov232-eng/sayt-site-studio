import { createServerFn } from "@tanstack/react-start";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { accessInput, trustedClientIp } from "./access-metadata";

export const checkGameEntry = createServerFn({ method: "POST" })
  .inputValidator(accessInput).handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: blocked, error } = await supabaseAdmin.rpc("game_entry_blocked", {
      _ip: trustedClientIp(getRequest().headers),
      _device: data.deviceId,
    });
    if (error) throw new Error("Giriş yoxlanılmadı. Yenidən cəhd edin.");
    if (blocked) throw new Error("Bu IP və ya brauzer üçün oyuna giriş qadağan edilib.");
    return { ok: true };
  });

export const adminGameBan = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ player: z.string().uuid(), ip: z.boolean(), device: z.boolean(), reason: z.string().trim().min(3).max(200), revoke: z.boolean() }))
  .handler(async ({ data, context }) => {
    const result = data.revoke
      ? await context.supabase.rpc("admin_game_unban", { _player: data.player })
      : await context.supabase.rpc("admin_game_ban", { _player: data.player, _ip: data.ip, _device: data.device, _reason: data.reason });
    if (result.error) throw new Error(result.error.message);
    return { ok: true };
  });

export const readGameBan = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ player: z.string().uuid() })).handler(async ({ data, context }) => {
    const { data: admin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (roleError || !admin) throw new Error("Yalnız administrator üçün");
    const { data: ban, error } = await context.supabase.from("game_access_bans").select("reason").eq("user_id", data.player).is("revoked_at", null).maybeSingle();
    if (error) throw new Error("Qadağa məlumatı açılmadı");
    return ban;
  });
// One admin action: ban the account's recorded IPs/browsers, then free its nickname for new signups.
export const adminBanAndRelease = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ player: z.string().uuid() })).handler(async ({ data, context }) => {
    const ban = await context.supabase.rpc("admin_game_ban", { _player: data.player, _ip: true, _device: true, _reason: "Qayda pozuntusu" });
    if (ban.error) throw new Error(ban.error.message);
    for (let attempt = 0; attempt < 3; attempt++) {
      const bytes = crypto.getRandomValues(new Uint8Array(3));
      const name = `Silinib_${Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("")}`;
      const released = await context.supabase.rpc("admin_release_nickname", { _player: data.player, _new: name });
      if (!released.error) return { ok: true, login: name };
      if (released.error.code !== "23505") throw new Error("Qadağa tətbiq edildi, amma ləqəb silinmədi. Yenidən cəhd edin.");
    }
    throw new Error("Qadağa tətbiq edildi, amma ləqəb silinmədi. Yenidən cəhd edin.");
  });

export const reserveRegistration = createServerFn({ method: "POST" })
  .inputValidator(accessInput).handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: ok, error } = await supabaseAdmin.rpc("reserve_registration" as never, {
      _ip: trustedClientIp(getRequest().headers),
      _device: data.deviceId,
    } as never);
    if (error) throw new Error("Qeydiyyat yoxlanılmadı. Yenidən cəhd edin.");
    if (ok === false) throw new Error("Bu cihazdan 1 saatda ən çox 2 qeydiyyat olar. Sonra cəhd edin.");
    return { ok: true };
  });
