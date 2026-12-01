export function vipTimeLeft(until: string | null | undefined, now: number) {
  const ms = until ? Math.max(0, new Date(until).getTime() - now) : 0;
  const hours = Math.floor(ms / 3_600_000);
  return { days: Math.floor(hours / 24), hours: hours % 24 };
}
