import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { createClickLimiter } from "@/lib/click-limiter";

type Notice = { text: string; until: number } | null;

export function FloodGuard() {
  const [notice, setNotice] = useState<Notice>(null);
  useEffect(() => {
    const limiter = createClickLimiter();
    const onClick = (e: MouseEvent) => {
      const target = e.target instanceof Element ? e.target.closest("a,button,input[type=submit],[role=button]") : null;
      if (!target) return;
      const verdict = limiter.hit(performance.now());
      if (verdict === "ok") return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (verdict === "blocked") return;
      setNotice({ text: "Çox tez-tez sorğu göndərirsiniz! 5 saniyə gözləyin.", until: Date.now() + 5000 });
      void supabase.rpc("report_flood").then(({ data }) => {
        const r = data as { level?: number; until?: string } | null;
        if (r?.level === 2) setNotice({ text: "Təkrar pozuntuya görə 30 dəqiqə gözləməlisiniz.", until: r.until ? new Date(r.until).getTime() : Date.now() + 30 * 60_000 });
      });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), Math.max(0, notice.until - Date.now()));
    return () => clearTimeout(timer);
  }, [notice]);
  if (!notice) return null;
  return <div role="alert" className="fixed inset-x-0 top-0 z-50 bg-destructive p-2 text-center text-sm font-bold text-destructive-foreground">{notice.text}</div>;
}
