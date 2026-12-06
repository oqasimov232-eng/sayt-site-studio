// Detects a newer published build by comparing the entry script named in fresh HTML.
const ENTRY = /<script[^>]*type="module"[^>]*src="(\/assets\/[^"]+\.js)"/;

export function entryScript(html: string): string | null {
  return ENTRY.exec(html)?.[1] ?? null;
}

/** True only when both builds are known, differ, and this build was not already reloaded for. */
export function shouldReload(current: string | null, latest: string | null, reloadedFor: string | null): boolean {
  return !!current && !!latest && current !== latest && reloadedFor !== latest;
}

export const VERSION_CHECK_GAP_MS = 60_000;

export const MAX_RELOAD_TRIES = 3;
export const VERSION_CACHE_PARAM = "_clan_build";

/** Bypass a stale document cache without losing the current game path, query or hash. */
export function freshVersionUrl(href: string, stamp: string): string {
  const url = new URL(href);
  url.searchParams.set(VERSION_CACHE_PARAM, stamp);
  return url.href;
}
/** How many reloads were already spent on this build, read from the saved "tries|build" note. */
export function reloadTries(saved: string | null, latest: string | null): number {
  if (!saved || !latest) return 0;
  const cut = saved.indexOf("|");
  if (cut < 0) return saved === latest ? 1 : 0;
  return saved.slice(cut + 1) === latest ? Number(saved.slice(0, cut)) || 0 : 0;
}
