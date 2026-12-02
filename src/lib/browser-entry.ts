import { z } from "zod";

export const browserEntryInput = z.object({ key: z.string().uuid(), confirm: z.boolean() });
export type BrowserEntry = { warn: boolean; concurrent: boolean; device?: string | undefined; ip?: string | null | undefined; at?: string | undefined };
export const browserEntryKey = (userId: string | undefined) => ["browser-entry", userId ?? ""] as const;
export const BROWSER_TOUCH_MS = 20_000;

// A random per-browser sign-in key, not a hardware fingerprint: it stays stable when the phone's IP changes.
let memoryKey: string | null = null;
export function getBrowserKey(): string {
  if (memoryKey) return memoryKey;
  const name = "clan-browser-key";
  try {
    const saved = window.localStorage.getItem(name);
    if (saved && z.string().uuid().safeParse(saved).success) return (memoryKey = saved);
    memoryKey = crypto.randomUUID();
    window.localStorage.setItem(name, memoryKey);
  } catch { memoryKey ??= crypto.randomUUID(); }
  return memoryKey;
}

// Sign-in, registration and the password page stay reachable so a warned owner can still change the password.
export function browserEntryBlocks(pathname: string): boolean {
  return !(pathname === "/" || pathname === "/index" || pathname === "/auth" || pathname === "/settings" || pathname.startsWith("/settings/"));
}
