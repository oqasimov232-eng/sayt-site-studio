import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { recordPlayerAccess } from "@/lib/player-access.functions";
import { getGameDeviceId } from "@/lib/access-metadata";
import { supabase } from "@/integrations/supabase/client";

export function PlayerAccessRecorder({ userId }: { userId: string }) {
  const record = useServerFn(recordPlayerAccess);
  useEffect(() => {
    const deviceId = getGameDeviceId();
    let sending = false;
    const send = async () => {
      if (sending || document.visibilityState !== "visible") return;
      sending = true;
      try {
        const result = await record({ data: { deviceId } });
        if (result.stale) {
          await supabase.auth.signOut({ scope: "local" });
          window.location.replace("/");
          return;
        }
        if (result.blocked) {
          await supabase.auth.signOut({ scope: "local" });
          window.location.replace("/?ban=1");
        }
      }
      catch { /* Optional metadata must never interrupt play or sign-in. */ }
      finally { sending = false; }
    };
    void send();
  }, [record, userId]);
  return null;
}