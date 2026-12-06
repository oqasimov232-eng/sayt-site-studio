// "Oxudum" for the New Year announcement; kept per player in this browser so the menu needs no extra request.
const key = (userId: string) => `yolka-notice-read:${userId}`;
const listeners = new Set<() => void>();

export function yolkaNoticeRead(userId: string): boolean {
  try { return window.localStorage.getItem(key(userId)) === "1"; } catch { return false; }
}
export function markYolkaNoticeRead(userId: string) {
  try { window.localStorage.setItem(key(userId), "1"); } catch { /* storage unavailable: hides until reload */ }
  hidden.add(userId);
  listeners.forEach(notify => notify());
}
const hidden = new Set<string>();
export const yolkaNoticeHidden = (userId: string) => hidden.has(userId) || yolkaNoticeRead(userId);
export function subscribeYolkaNotice(notify: () => void) { listeners.add(notify); return () => { listeners.delete(notify); }; }
