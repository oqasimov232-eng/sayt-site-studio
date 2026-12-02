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
