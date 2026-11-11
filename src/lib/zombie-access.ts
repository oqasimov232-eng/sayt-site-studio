export type ZombieAccess = { room: string; battles: string[] } | null;
export function zombieAllowsPath(access: ZombieAccess, pathname: string) {
  if (!access) return true;
  const base = `/castles/zombie/room/${access.room}`;
  return [base, `${base}/info`, `${base}/invite`, ...access.battles.map(id => `/battle/${id}`)].includes(pathname.replace(/\/$/, ""));
}