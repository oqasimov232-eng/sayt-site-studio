import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { touchBrowserEntry } from "@/lib/browser-entry.functions";
import { BROWSER_TOUCH_MS, browserEntryBlocks, browserEntryKey, getBrowserKey, type BrowserEntry } from "@/lib/browser-entry";
import { bakuClock, bakuDate } from "@/lib/game-time";
import { WapShell } from "@/components/wap";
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
  const seq = useRef(0);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // Checked on real clicks, page changes and tab return: no timers, and never awaited by a click or navigation.
  useEffect(() => {
    if (!userId) return;
    const run = () => {
      if (document.visibilityState !== "visible" || Date.now() - last.current < BROWSER_TOUCH_MS) return;
      last.current = Date.now();
      const mine = ++seq.current;
      // A newer answer (such as Davam et) always wins over a slower earlier check.
      touch({ data: { key: getBrowserKey(), confirm: false } }).then(result => { if (mine === seq.current) cache.setQueryData(browserEntryKey(userId), result); }, () => {});
    };
    run();
    document.addEventListener("visibilitychange", run);
    document.addEventListener("pointerdown", run, { passive: true });
    return () => { document.removeEventListener("visibilitychange", run); document.removeEventListener("pointerdown", run); };
  }, [userId, pathname, touch, cache]);

  if (!userId || !entry?.warn || !browserEntryBlocks(pathname)) return <>{children}</>;

  const proceed = async () => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setFailed(false);
    try {
      const mine = ++seq.current;
      const result = await touch({ data: { key: getBrowserKey(), confirm: true } });
      last.current = Date.now();
      if (mine === seq.current) cache.setQueryData(browserEntryKey(userId), result);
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
      <div className="browser-entry" role="alert">
        <h1 className="browser-entry-title"><span aria-hidden="true">⚠</span> Diqqət Xəbərdarlıq</h1>
        <div className="browser-entry-details">
          <p>Sonuncu dəfə brauzer: <b>{entry.device || "Naməlum brauzer"}</b></p>
          {entry.ip && <p>IP: {entry.ip}</p>}
          {Number.isFinite(seen) && <p>{bakuDate(seen)} {bakuClock(seen)}</p>}
          <p className="browser-entry-advice">Əgər məlumat sizə aid deyilsə, parolunuzu dəyişməyi unutmayın.</p>
        </div>
        {entry.concurrent && <p className="wap-error">Hazırda bu hesabda başqa brauzerdən də klik edilir. O biri tərəf dayananda «Davam et» ilə oyuna keçəcəksiniz.</p>}
        {failed && <p className="wap-error">Yoxlama alınmadı. Yenidən cəhd edin.</p>}
        <Button variant="ghost" className="browser-entry-continue" disabled={busy} onClick={() => { void proceed(); }}>Davam et</Button>
        <p><Link to="/settings" search={{ view: "password" }}>Parolu dəyiş</Link></p>
        <p><Button variant="ghost" className="browser-entry-exit" disabled={busy} onClick={() => { void leave(); }}>Çıxış</Button></p>
      </div>
    </WapShell>
  );
}
