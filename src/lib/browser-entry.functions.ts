import { createServerFn } from "@tanstack/react-start";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { describeDevice, trustedClientIp } from "./access-metadata";
import { browserEntryInput, type BrowserEntry } from "./browser-entry";

export const touchBrowserEntry = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(browserEntryInput).handler(async ({ context, data }): Promise<BrowserEntry> => {
    setResponseHeader("Cache-Control", "no-store");
    const headers = getRequest().headers;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // The caller supplies only its browser key; user, IP and browser name come from the verified request.
    const { data: result, error } = await supabaseAdmin.rpc("browser_entry_touch", {
      _user: context.userId, _key: data.key, _ip: trustedClientIp(headers),
      _device: describeDevice((headers.get("user-agent") ?? "").slice(0, 512)), _confirm: data.confirm,
    });
    if (error) throw new Error("Giriş yoxlanılmadı");
    const row = (result ?? {}) as Record<string, unknown>;
    return {
      warn: row["warn"] === true, concurrent: row["concurrent"] === true,
      device: typeof row["device"] === "string" ? row["device"] : undefined,
      ip: typeof row["ip"] === "string" ? row["ip"] : null,
      at: typeof row["at"] === "string" ? row["at"] : undefined,
    };
  });
