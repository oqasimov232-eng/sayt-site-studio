import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { recordPlayerAccess } from "@/lib/player-access.functions";
import { accessInput } from "@/lib/access-metadata";

export function PlayerAccessRecorder({ userId }: { userId: string }) {
  const record = useServerFn(recordPlayerAccess);
  useEffect(() => {
    let deviceId: string = window.crypto.randomUUID();
    try {
      const saved = window.localStorage.getItem("clan-device-id");
      deviceId = saved && accessInput.safeParse({ deviceId: saved }).success ? saved : window.crypto.randomUUID();
      window.localStorage.setItem("clan-device-id", deviceId);
    } catch { /* Storage disabled: use an ephemeral random identifier. */ }
    let sending = false;
    const send = async () => {
      if (sending || document.visibilityState !== "visible") return;
      sending = true;
      try { await record({ data: { deviceId } }); }
      catch { /* Optional metadata must never interrupt play or sign-in. */ }
      finally { sending = false; }
    };
    void send();
    const timer = window.setInterval(send, 300_000);
    return () => window.clearInterval(timer);
  }, [record, userId]);
  return null;
}