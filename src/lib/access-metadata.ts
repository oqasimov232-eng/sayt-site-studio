import { z } from "zod";

export const accessInput = z.object({ deviceId: z.string().uuid() });

// Hardware-derived browser fingerprint: survives cache clears, incognito and other browsers on the same phone.
let cachedDeviceId: string | null = null;
function hash128(text: string): string {
  let h = [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h = h.map((v, k) => Math.imul(v ^ c, 0x01000193 + k * 2654435761) >>> 0);
  }
  return h.map(v => v.toString(16).padStart(8, "0")).join("");
}
export function getGameDeviceId(): string {
  if (cachedDeviceId) return cachedDeviceId;
  const parts: string[] = [];
  try {
    const s = window.screen;
    parts.push(`${s.width}x${s.height}x${s.colorDepth}`, String(window.devicePixelRatio), String(navigator.hardwareConcurrency ?? ""),
      String((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? ""), String(navigator.maxTouchPoints ?? ""),
      Intl.DateTimeFormat().resolvedOptions().timeZone, navigator.platform ?? "");
    const canvas = document.createElement("canvas"); canvas.width = 220; canvas.height = 40;
    const ctx = canvas.getContext("2d");
    if (ctx) { ctx.textBaseline = "top"; ctx.font = "16px Arial"; ctx.fillStyle = "#f60"; ctx.fillRect(10, 5, 90, 20); ctx.fillStyle = "#069"; ctx.fillText("clan.az \u{1F6E1} 9ж", 4, 12); parts.push(canvas.toDataURL()); }
    const gl = document.createElement("canvas").getContext("webgl") as WebGLRenderingContext | null;
    if (gl) { const ext = gl.getExtension("WEBGL_debug_renderer_info"); parts.push(String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)), String(gl.getParameter(gl.MAX_TEXTURE_SIZE))); }
  } catch { parts.push("fallback"); }
  const h = hash128(parts.join("|"));
  cachedDeviceId = `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
  return cachedDeviceId;
}

export function trustedClientIp(headers: Headers): string | null {
  const candidates = [headers.get("cf-connecting-ip"), headers.get("x-real-ip"), headers.get("x-forwarded-for")?.split(",")[0]];
  for (const raw of candidates) { const ip = raw?.trim(); if (ip && z.string().ip().safeParse(ip).success) return ip; }
  return null;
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
  const browser = /ClanAndroid\//.test(ua) ? "CLAN.AZ Tətbiqi" : /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "Naməlum brauzer";
  return `${device} · ${browser}`;
}

export type AccessReport = {
  records: { ip: string | null; device: string; first_seen: string; last_seen: string }[];
  matches: { id: string; login: string; same_ip: boolean; same_device: boolean; last_seen: string }[];
};