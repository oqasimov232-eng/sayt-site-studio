import type { ErrorComponentProps } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { communityAction } from "@/lib/community.functions";
export function useCommunityAction(userId: string) {
  const fn = useServerFn(communityAction); const cache = useQueryClient();
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  async function run(data: Parameters<typeof fn>[0]["data"]) {
    setBusy(true); setMessage("");
    try { const result = await fn({ data }); await Promise.all([cache.invalidateQueries({ queryKey: ["community", userId] }), cache.invalidateQueries({ queryKey: ["profile"] })]); setMessage("Yadda saxlanıldı"); return result; }
    catch (e) { setMessage(e instanceof Error ? e.message : "Əməliyyat alınmadı"); return undefined; }
    finally { setBusy(false); }
  }
  return { run, busy, message };
}
export function CommunityError({ error }: ErrorComponentProps) { return <p role="alert" className="wap-error">{error instanceof Error ? error.message : "Məlumatlar yüklənmədi"}</p>; }
export function CommunityMissing() { return <p className="wap-error">Səhifə tapılmadı</p>; }