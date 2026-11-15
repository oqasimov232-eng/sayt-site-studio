import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { resolveSessionEntry } from "@/lib/session-entry";
import { WapShell, WapTitle } from "@/components/wap";

export function EntryPlaceholder() {
  return <WapShell><WapTitle>[QANLI EFSANE]</WapTitle></WapShell>;
}

export function SessionEntry({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [signedOut, setSignedOut] = useState(false);
  useEffect(() => {
    let live = true;
    let pending = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let delay = 1500;
    const check = async () => {
      if (!live || pending) return;
      pending = true;
      if (timer) clearTimeout(timer);
      const result = await resolveSessionEntry(supabase.auth);
      pending = false;
      if (!live) return;
      if (result === "signed-out") { setSignedOut(true); return; }
      if (result === "ready") {
        try { await navigate({ to: "/game", replace: true }); return; }
        catch { /* A failed page request must not discard the remembered account. */ }
      }
      timer = setTimeout(() => { void check(); }, delay);
      delay = Math.min(delay * 2, 10000);
    };
    const wake = () => { if (document.visibilityState === "visible") void check(); };
    void check();
    window.addEventListener("online", wake);
    window.addEventListener("focus", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
      window.removeEventListener("online", wake);
      window.removeEventListener("focus", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [navigate]);
  return signedOut ? children : <EntryPlaceholder />;
}