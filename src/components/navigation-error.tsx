import { useEffect, useState } from "react";
import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { claimRecovery, navigationFailure } from "@/lib/navigation-recovery";
import { reportLovableError } from "@/lib/lovable-error-reporting";

export function NavigationError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const kind = navigationFailure(error);
  const [waiting, setWaiting] = useState(kind !== null);
  useEffect(() => {
    reportLovableError(error, { boundary: "navigation_error" });
    if (!kind || !claimRecovery(sessionStorage, window.location.href, Date.now())) { setWaiting(false); return; }
    if (kind === "chunk") { window.location.reload(); return; }
    // Retry route reads only, never replay purchases, attacks or other writes.
    void router.invalidate().then(() => reset()).catch(() => setWaiting(false));
    const timer = window.setTimeout(() => setWaiting(false), 3000);
    return () => window.clearTimeout(timer);
  }, [error, kind, reset, router]);
  if (waiting) return <div className="wap-shell" aria-busy="true" />;
  return <div className="wap-shell"><p className="wap-error" role="alert">Səhifə açıla bilmədi.</p><Button variant="wap" onClick={() => { void router.invalidate().then(() => reset()); }}>Yenidən cəhd et</Button></div>;
}