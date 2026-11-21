import { z } from "zod";

export const accessInput = z.object({ deviceId: z.string().uuid() });

// Browser identifiers are resettable signals, never authentication credentials.
export function getGameDeviceId(): string {
  try {
    const saved = window.localStorage.getItem("clan-device-id");
    if (saved && accessInput.safeParse({ deviceId: saved }).success) return saved;
    const id = window.crypto.randomUUID();
    window.localStorage.setItem("clan-device-id", id);
    return id;
  } catch { return window.crypto.randomUUID(); }
}

export function trustedClientIp(headers: Headers): string | null {
  // Cloudflare overwrites this header at the edge; never trust forwarded-for.
  if (!headers.get("cf-ray")) return null;
  const ip = headers.get("cf-connecting-ip")?.trim();
  return ip && z.string().ip().safeParse(ip).success ? ip : null;
}

export function describeDevice(ua: string): string {
  let device = "Naməlum cihaz";
  if (/iPhone/i.test(ua)) device = "iPhone";
  else if (/iPad/i.test(ua)) device = "iPad";
  else if (/Android/i.test(ua)) {
    const model = ua.match(/Android[^;)]*;\s*(?:[a-z]{2}(?:[-_][A-Z]{2})?;\s*)?([^;)]+?)(?:\s+Build\/[^;)]*)?(?:;|\))/)?.[1]?.trim();
    device = model && model !== "K" ? `Android · ${model}` : "Android";
  } else if (/Windows/i.test(ua)) device = "Windows";
  else if (/Macintosh/i.test(ua)) device = "Mac";
  else if (/Linux/i.test(ua)) device = "Linux";
  const browser = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "Naməlum brauzer";
  return `${device} · ${browser}`;
}

export type AccessReport = {
  records: { ip: string | null; device: string; first_seen: string; last_seen: string }[];
  matches: { id: string; login: string; same_ip: boolean; same_device: boolean; last_seen: string }[];
};