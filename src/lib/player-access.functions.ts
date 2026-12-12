import { createServerFn } from "@tanstack/react-start";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { accessInput, describeDevice, trustedClientIp, type AccessReport } from "./access-metadata";

export const recordPlayerAccess = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(accessInput).handler(async ({ context, data }) => {
    const headers = getRequest().headers;
    const agent = (headers.get("user-agent") ?? "").slice(0, 512);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // The authenticated caller supplies neither the target user nor the IP.
    const { error } = await supabaseAdmin.rpc("record_player_access", {
      _user: context.userId, _ip: trustedClientIp(headers),
      _device_id: data.deviceId, _device: describeDevice(agent), _agent: agent,
    });
    if (error) throw new Error("Giriş məlumatı qeydə alınmadı");
    const { data: blocked, error: banError } = await supabaseAdmin.rpc("game_entry_blocked", {
      _user: context.userId, _device: data.deviceId,
      _ip: trustedClientIp(headers),
    });
    if (banError) throw new Error("Giriş yoxlanılmadı");
    // Evaluated with the caller's own token, so only a pre-reset session is reported.
    const { data: stale } = await context.supabase.rpc("session_stale");
    return { ok: !blocked && !stale, blocked: !!blocked, stale: !!stale };
  });

export const readPlayerAccess = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ player: z.string().uuid() })).handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const { data: result, error } = await context.supabase.rpc("admin_player_access", { _player: data.player });
    if (error) throw new Error("Giriş məlumatları yalnız administrator üçün açılır");
    return result as unknown as AccessReport;
  });

export type AndroidAppPlayers = { total: number; players: { id: string; login: string; last_seen: string }[] };

export const readAndroidAppPlayers = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ page: z.number().int().min(0).max(100000) })).handler(async ({ context, data }): Promise<AndroidAppPlayers> => {
    setResponseHeader("Cache-Control", "no-store");
    const { data: result, error } = await context.supabase.rpc("admin_android_app_players", { _page: data.page });
    if (error) throw new Error("Tətbiq istifadəçiləri yalnız administrator üçün açılır");
    return result as unknown as AndroidAppPlayers;
  });