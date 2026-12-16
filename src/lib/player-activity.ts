import { ONLINE_WINDOW_MS } from "./game-time";

// Shared across route changes and tabs, but never used for authorization.
export const activityKey = (userId: string) => `player-activity:${userId}`;
export const PLAYER_PRESENCE_REFRESH_EVENT = "player-presence-refresh";
export function requestOnlinePresenceRefresh() {
  window.dispatchEvent(new Event(PLAYER_PRESENCE_REFRESH_EVENT));
}
export function activityExpired(lastActivity: number, now: number) {
  return now - lastActivity >= ONLINE_WINDOW_MS;
}

export function watchPlayerActivity(userId: string, onExpire: () => void, storage = window.localStorage, onResume: () => void = () => {}) {
  const key = activityKey(userId);
  const stored = Number(storage.getItem(key));
  let lastActivity = stored > 0 && stored <= Date.now() ? stored : Date.now();
  let expired = false;
  storage.setItem(key, String(lastActivity));
  const check = () => {
    const shared = Number(storage.getItem(key));
    if (shared > lastActivity && shared <= Date.now()) {
      lastActivity = shared;
      const wasExpired = expired;
      expired = activityExpired(lastActivity, Date.now());
      if (wasExpired && !expired) onResume();
    }
    if (!expired && activityExpired(lastActivity, Date.now())) {
      expired = true;
      onExpire();
    }
    return expired;
  };
  const activity = (event: Event) => {
    if (!event.isTrusted || document.visibilityState !== "visible") return;
    check();
    const wasExpired = expired;
    const now = Date.now();
    // Bound writes during continuous mouse movement.
    if (now - lastActivity < 1000) return;
    lastActivity = now;
    expired = false;
    storage.setItem(key, String(now));
    if (wasExpired) onResume();
  };
  const events = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"];
  events.forEach(name => document.addEventListener(name, activity, { passive: true, capture: true }));
  document.addEventListener("visibilitychange", check);
  window.addEventListener("focus", check);
  window.addEventListener("storage", check);
  const timer = window.setInterval(check, 1000);
  check();
  return {
    idleMs: () => { check(); return Math.max(0, Date.now() - lastActivity); },
    stop: () => {
      clearInterval(timer);
      events.forEach(name => document.removeEventListener(name, activity, true));
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("storage", check);
    },
  };
}