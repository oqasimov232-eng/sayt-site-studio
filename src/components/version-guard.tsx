import { useEffect, useRef } from "react";
import { useLocation } from "@tanstack/react-router";
import { entryScript, MAX_RELOAD_TRIES, reloadTries, shouldReload, VERSION_CHECK_GAP_MS } from "@/lib/version-check";

const KEY = "version-reloaded-for";

function typing(): boolean {
  const el = document.activeElement;
  return (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.value !== "";
}

/** Loads the newest published build without a manual refresh; never blocks navigation. */
export function VersionGuard() {
  const { pathname } = useLocation();
  const check = useRef<() => void>(() => {});
  useEffect(() => {
    const current = document.querySelector<HTMLScriptElement>('script[type="module"][src^="/assets/"]')?.getAttribute("src") ?? null;
    if (!current) return;
    let last = Date.now();
    let busy = false;
    let latest: string | null = null;
    const apply = () => {
      let saved: string | null = null;
      try { saved = window.sessionStorage.getItem(KEY); } catch { /* storage unavailable */ }
      const tries = reloadTries(saved, latest);
      // A reload that still got the old build is retried a few times, so nobody stays on a stale copy.
      if (!shouldReload(current, latest, tries >= MAX_RELOAD_TRIES ? latest : null) || typing()) return;
      try { window.sessionStorage.setItem(KEY, `${tries + 1}|${latest ?? ""}`); } catch { return; }
      window.location.reload();
    };
    const run = async () => {
      if (latest) { apply(); return; }
      if (busy || document.visibilityState !== "visible" || Date.now() - last < VERSION_CHECK_GAP_MS) return;
      busy = true;
      last = Date.now();
      try {
        const res = await fetch("/", { cache: "no-store", credentials: "omit" });
        if (res.ok) latest = entryScript(await res.text());
        if (latest === current) latest = null;
        apply();
      } catch { /* offline: try again later */ }
      finally { busy = false; }
    };
    check.current = () => { void run(); };
    const onVisible = () => { if (document.visibilityState === "visible") void run(); };
    document.addEventListener("visibilitychange", onVisible);
    document.addEventListener("pointerdown", check.current, { passive: true });
    window.addEventListener("pageshow", onVisible);
    const onInput = check.current;
    return () => { document.removeEventListener("visibilitychange", onVisible); document.removeEventListener("pointerdown", onInput); window.removeEventListener("pageshow", onVisible); };
  }, []);
  useEffect(() => { check.current(); }, [pathname]);
  return null;
}
