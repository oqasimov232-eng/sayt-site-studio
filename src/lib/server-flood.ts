import { createClickLimiter } from "./click-limiter";

// Server requests and browser clicks each allow 15 actions per second.
export const SERVER_LIMIT = 15;
const limiters = new Map<string, ReturnType<typeof createClickLimiter>>();

export function serverFloodHit(key: string, now: number) {
  let l = limiters.get(key);
  if (!l) {
    if (limiters.size > 5000) limiters.clear();
    l = createClickLimiter(SERVER_LIMIT, 1000, 5000);
    limiters.set(key, l);
  }
  return l.hit(now);
}

export function floodKey(headers: Headers) {
  const auth = headers.get("authorization");
  if (auth) return "t:" + auth.slice(-24);
  return "ip:" + (headers.get("cf-connecting-ip") ?? headers.get("x-forwarded-for") ?? "unknown");
}
