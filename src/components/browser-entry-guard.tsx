import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { touchBrowserEntry } from "@/lib/browser-entry.functions";
import { BROWSER_TOUCH_MS, browserEntryBlocks, browserEntryKey, getBrowserKey, type BrowserEntry } from "@/lib/browser-entry";
import { bakuClock, bakuDate } from "@/lib/game-time";
import { WapShell, WapTitle } from "@/components/wap";
import { Button } from "@/components/ui/button";

export function BrowserEntryGuard({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const touch = useServerFn(touchBrowserEntry);
  const { data: user } = useQuery({ queryKey: ["zombie-guard-session"], queryFn: async () => (await supabase.auth.getSession()).data.session?.user ?? null, retry: false, staleTime: 60_000 });
  const userId = user?.id;
  const { data: entry } = useQuery<BrowserEntry | null>({ queryKey: browserEntryKey(userId), queryFn: () => null, enabled: false });
  const last = useRef(0);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // Checked on page changes and tab return only: no timers, and never awaited by navigation.
  useEffect(() => {
    if (!userId) return;
    const run = () => {
      if (document.visibilityState !== "visible" || Date.now() - last.current < BROWSER_TOUCH_MS) return;
      last.current = Date.now();
      touch({ data: { key: getBrowserKey(), confirm: false } }).then(result => cache.setQueryData(browserEntryKey(userId), result), () => {});
    };
    run();
    document.addEventListener("visibilitychange", run);
    return () => document.removeEventListener("visibilitychange", run);
  }, [userId, pathname, touch, cache]);

  if (!userId || !entry?.warn || !browserEntryBlocks(pathname)) return <>{children}</>;

  const proceed = async () => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setFailed(false);
    try {
      const result = await touch({ data: { key: getBrowserKey(), confirm: true } });
      last.current = Date.now();
      cache.setQueryData(browserEntryKey(userId), result);
      if (!result.warn) await navigate({ to: "/game" });
    } catch { setFailed(true); }
    finally { pending.current = false; setBusy(false); }
  };
  const leave = async () => {
    if (pending.current) return;
    pending.current = true; setBusy(true);
    try {
      await Promise.allSettled([supabase.rpc("browser_entry_leave", { _key: getBrowserKey() }), supabase.rpc("player_offline")]);
      await supabase.auth.signOut({ scope: "local" });
    } finally { pending.current = false; setBusy(false); window.location.replace("/"); }
  };
  const seen = entry.at ? Date.parse(entry.at) : NaN;

  return (
    <WapShell footer={false}>
      <WapTitle>[DİQQƏT]</WapTitle>
      <div className="wap-login-form browser-entry" role="alert">
        <p className="wap-error">Sonuncu dəfə bu brauzerdən oyuna daxil olunub:</p>
        <p><b>{entry.device || "Naməlum brauzer"}</b></p>
        {entry.ip && <p>IP: {entry.ip}</p>}
        {Number.isFinite(seen) && <p>{bakuDate(seen)} {bakuClock(seen)}</p>}
        <p>Əgər bu siz deyilsinizsə, parolu dəyişin.</p>
        {entry.concurrent && <p className="wap-error">Hazırda bu hesabda başqa brauzer də aktivdir. Biri hesabdan çıxana qədər bu xəbərdarlıq görünəcək.</p>}
        {failed && <p className="wap-error">Yoxlama alınmadı. Yenidən cəhd edin.</p>}
        <Button variant="wap" disabled={busy} onClick={() => { void proceed(); }}>Davam et</Button>
        <p><Link to="/settings" search={{ view: "password" }}>Parolu dəyiş</Link></p>
        <p><button type="button" className="browser-entry-exit" disabled={busy} onClick={() => { void leave(); }}>Çıxış</button></p>
      </div>
    </WapShell>
  );
}
