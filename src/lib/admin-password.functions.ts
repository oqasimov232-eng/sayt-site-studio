import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Admin-only: role verified via the caller's own client before any privileged call.
export const adminSetPassword = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ player: z.string().uuid(), password: z.string().min(6).max(72) }))
  .handler(async ({ data, context }) => {
    const { data: admin, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (error || !admin) throw new Error("Yalnız administrator üçün");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: e } = await supabaseAdmin.auth.admin.updateUserById(data.player, { password: data.password });
    if (e) throw new Error(/weak|guess|pwned/i.test(e.message) ? "Bu parol çox zəifdir (12345678, 88888888 kimi). Hərf və rəqəmlə daha güclü parol yazın" : "Parol dəyişdirilmədi");
    // Old sessions must not outlive the old password.
    const { error: revokeError } = await supabaseAdmin.rpc("admin_revoke_sessions", { _player: data.player });
    if (revokeError) throw new Error("Parol dəyişdi, amma köhnə girişlər bağlanmadı; yenidən cəhd edin");
    return { ok: true };
  });
