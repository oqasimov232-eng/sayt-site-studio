// Only code is warmed: never call route loaders, access checks or game RPCs.
export const corePagePaths = ["/game", "/bag", "/warrior", "/castles", "/mobs", "/chat"] as const;

export function createCodeWarmer(load: (pathname: string) => Promise<void>) {
  const warmed = new Map<string, Promise<void>>();
  return (pathname: string) => {
    const existing = warmed.get(pathname);
    if (existing) return existing;
    const pending = Promise.resolve().then(() => load(pathname)).catch(() => {
      // A failed download must not block navigation or prevent a later retry.
      warmed.delete(pathname);
    });
    warmed.set(pathname, pending);
    return pending;
  };
}

export function internalPage(href: string, origin: string): string | null {
  try {
    const url = new URL(href, origin);
    return url.origin === origin ? url.pathname : null;
  } catch {
    return null;
  }
}