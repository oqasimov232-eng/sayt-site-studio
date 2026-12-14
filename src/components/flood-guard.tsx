import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { createClickLimiter } from "@/lib/click-limiter";
import { HUMAN_CHECK_EVENT } from "@/lib/human-check";

type Notice = { text: string; until: number } | null;

export function FloodGuard() {
  const [notice, setNotice] = useState<Notice>(null);
  useEffect(() => {
    const limiter = createClickLimiter();
    let userId: string | null = null;
    let expires = 0;
    let scriptReportedAt = 0;
    const save = (until: number) => {
      expires = until;
      limiter.blockUntil(performance.now() + Math.max(0, until - Date.now()));
      if (userId) { try { localStorage.setItem(`clan-flood-${userId}`, String(until)); } catch { /* Storage may be unavailable. */ } }
    };
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user.id ?? null;
      if (nextUser !== userId) { limiter.reset(); expires = 0; setNotice(null); }
      userId = nextUser;
      let until = 0;
      if (userId) { try { until = Number(localStorage.getItem(`clan-flood-${userId}`)) || 0; } catch { /* Optional local persistence. */ } }
      if (until > Date.now()) {
        save(until);
        setNotice({ text: "Çox tez-tez sorğu göndərmisiniz. Gözləmə müddəti hələ bitməyib.", until });
        const checkUser = userId ?? "";
        void supabase.rpc("game_account_blocked", { _user: checkUser }).then(({ data, error }) => {
          if (error || data !== false || checkUser !== userId) return;
          try { localStorage.removeItem(`clan-flood-${checkUser}`); } catch { /* Optional local persistence. */ }
          limiter.reset(); expires = 0; setNotice(null);
        }, () => { /* Keep local cooldown on network failure. */ });
      }
    });
    const onClick = (e: MouseEvent) => {
      const target = e.target instanceof Element ? e.target.closest("a,button,input[type=submit],[role=button]") : null;
      if (!target) return;
      // A click produced by code (userscript, auto-clicker extension) is dropped; real taps and keys are trusted.
      if (!e.isTrusted && import.meta.env.MODE !== "test") {
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
        // The database raises the digit check at once; the event only makes the open page show it.
        if (userId && Date.now() - scriptReportedAt > 5000) {
          scriptReportedAt = Date.now();
          void supabase.rpc("report_script_click").then(() => { window.dispatchEvent(new Event(HUMAN_CHECK_EVENT)); }, () => {});
        }
        return;
      }
      const verdict = limiter.hit(performance.now());
      if (verdict === "ok") return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (verdict === "blocked") return;
      save(Date.now() + 5000);
      setNotice({ text: "Çox tez-tez sorğu göndərirsiniz! 5 saniyə gözləyin.", until: expires });
      const reportingUser = userId;
      void supabase.rpc("report_flood").then(({ data }) => {
        if (reportingUser !== userId) return;
        const r = data as { level?: number; until?: string } | null;
        if (r?.level === 2) {
          save(r.until ? new Date(r.until).getTime() : Date.now() + 30 * 60_000);
          setNotice({ text: "Təkrar pozuntuya görə 30 dəqiqə gözləməlisiniz.", until: expires });
        }
      }, () => { /* Local cooldown remains active during network failure. */ });
    };
    document.addEventListener("click", onClick, true);
    return () => { subscription.subscription.unsubscribe(); document.removeEventListener("click", onClick, true); };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), Math.max(0, notice.until - Date.now()));
    return () => clearTimeout(timer);
  }, [notice]);
  if (!notice) return null;
  return <div role="alert" className="fixed inset-x-0 top-0 z-50 bg-destructive p-2 text-center text-sm font-bold text-destructive-foreground">{notice.text}</div>;
}
