import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ownPasswordInput } from "./own-password";

// The target is always the verified caller; every browser's saved sign-in is revoked with the old password.
export const changeOwnPassword = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(ownPasswordInput).handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(context.userId, { password: data.password });
    if (error) return { ok: false as const, message: "Parol dəyişdirilmədi. Yenidən cəhd edin." };
    const { error: revokeError } = await supabaseAdmin.rpc("admin_revoke_sessions", { _player: context.userId });
    if (revokeError) return { ok: false as const, message: "Parol dəyişdi, amma köhnə girişlər bağlanmadı; yenidən cəhd edin." };
    await supabaseAdmin.from("player_browser_entries").delete().eq("user_id", context.userId);
    return { ok: true as const, message: "" };
  });
