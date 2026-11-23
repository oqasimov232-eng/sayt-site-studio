export const CLICK_LIMIT = 15;
export const CLICK_WINDOW_MS = 1000;
export const CLICK_COOLDOWN_MS = 5000;

export type ClickVerdict = "ok" | "blocked" | "trip";

// More than 15 clicks inside one second trips a 5-second cooldown; clicks during it are dropped.
export function createClickLimiter(limit = CLICK_LIMIT, windowMs = CLICK_WINDOW_MS, cooldownMs = CLICK_COOLDOWN_MS) {
  let times: number[] = [];
  let until = 0;
  return {
    hit(now: number): ClickVerdict {
      if (now < until) return "blocked";
      times = times.filter(t => now - t < windowMs);
      times.push(now);
      if (times.length <= limit) return "ok";
      times = [];
      until = now + cooldownMs;
      return "trip";
    },
    remaining(now: number) { return Math.max(0, until - now); },
    blockUntil(value: number) { until = Math.max(until, value); },
    reset() { times = []; until = 0; },
  };
}
