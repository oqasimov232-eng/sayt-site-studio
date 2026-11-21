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
    return { ok: !blocked, blocked: !!blocked };
  });

export const readPlayerAccess = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ player: z.string().uuid() })).handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const { data: result, error } = await context.supabase.rpc("admin_player_access", { _player: data.player });
    if (error) throw new Error("Giriş məlumatları yalnız administrator üçün açılır");
    return result as unknown as AccessReport;
  });