import { useEffect, useRef } from "react";
import { useLocation } from "@tanstack/react-router";
import { entryScript, freshVersionUrl, MAX_RELOAD_TRIES, reloadTries, shouldReload, VERSION_CACHE_PARAM, VERSION_CHECK_GAP_MS } from "@/lib/version-check";

const KEY = "version-reloaded-for";

function typing(): boolean {
  const el = document.activeElement;
  return (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.value !== "";
}

/** Loads the newest published build without a manual refresh; never blocks navigation. */
export function VersionGuard() {
  const { pathname } = useLocation();
  const check = useRef<(force?: boolean) => void>(() => {});
  useEffect(() => {
    const clean = new URL(window.location.href);
    if (clean.searchParams.has(VERSION_CACHE_PARAM)) {
      clean.searchParams.delete(VERSION_CACHE_PARAM);
      window.history.replaceState(window.history.state, "", clean.href);
    }
    const current = document.querySelector<HTMLScriptElement>('script[type="module"][src^="/assets/"]')?.getAttribute("src") ?? null;
    if (!current) return;
    let last = 0;
    let busy = false;
    let latest: string | null = null;
    let reloading = false;
    const apply = () => {
      if (reloading) return;
      let saved: string | null = null;
      try { saved = window.sessionStorage.getItem(KEY); } catch { /* storage unavailable */ }
      const tries = reloadTries(saved, latest);
      // A reload that still got the old build is retried a few times, so nobody stays on a stale copy.
      if (!shouldReload(current, latest, tries >= MAX_RELOAD_TRIES ? latest : null) || typing()) return;
      try { window.sessionStorage.setItem(KEY, `${tries + 1}|${latest ?? ""}`); } catch { /* fresh URL still bypasses the cache */ }
      reloading = true;
      window.location.replace(freshVersionUrl(window.location.href, `${Date.now()}-${tries + 1}`));
    };
    const run = async (force = false) => {
      if (busy || reloading || document.visibilityState !== "visible") return;
      if (force) {
        latest = null;
        try { window.sessionStorage.removeItem(KEY); } catch { /* storage unavailable */ }
      }
      if (latest) { apply(); return; }
      if (!force && Date.now() - last < VERSION_CHECK_GAP_MS) return;
      busy = true;
      last = Date.now();
      try {
        const res = await fetch(freshVersionUrl(`${window.location.origin}/`, String(Date.now())), { cache: "no-store", credentials: "omit" });
        if (res.ok) latest = entryScript(await res.text());
        if (latest === current) latest = null;
        apply();
      } catch { /* offline: try again later */ }
      finally { busy = false; }
    };
    check.current = (force = false) => { void run(force); };
    const onVisible = () => { if (document.visibilityState === "visible") void run(true); };
    const onInput = () => { void run(); };
    document.addEventListener("visibilitychange", onVisible);
    document.addEventListener("pointerdown", onInput, { passive: true });
    window.addEventListener("pageshow", onVisible);
    return () => { document.removeEventListener("visibilitychange", onVisible); document.removeEventListener("pointerdown", onInput); window.removeEventListener("pageshow", onVisible); };
  }, []);
  useEffect(() => { check.current(); }, [pathname]);
  return null;
}
