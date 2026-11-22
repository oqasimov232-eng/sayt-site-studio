export function navigationFailure(error: unknown): "chunk" | "network" | null {
  const message = error instanceof Error ? error.message : typeof error === "object" && error !== null && "message" in error ? String(error.message) : String(error);
  if (/Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .* failed|ChunkLoadError|Unable to preload CSS/i.test(message)) return "chunk";
  if (/Failed to fetch|fetch failed|NetworkError|network request failed|Load failed|ERR_NETWORK/i.test(message)) return "network";
  return null;
}

export function claimRecovery(storage: Pick<Storage, "getItem" | "setItem">, path: string, now: number) {
  const key = `navigation-recovery:${path}`;
  try {
    const previous = storage.getItem(key);
    if (previous !== null && now - Number(previous) < 60_000) return false;
    storage.setItem(key, String(now));
    return true;
  } catch { return false; }
}