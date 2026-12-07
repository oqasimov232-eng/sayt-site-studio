export type ZombieAccess = { room: string; battles: string[] } | null;
export function rememberZombieBattle(access: ZombieAccess | undefined, room: string, battle: string): NonNullable<ZombieAccess> {
  return { room, battles: [...new Set([...(access?.room === room ? access.battles : []), battle])] };
}
export function zombieAllowsPath(access: ZombieAccess, pathname: string) {
  if (!access) return true;
  const base = `/castles/zombie/room/${access.room}`;
  return ["/energy", base, `${base}/info`, `${base}/invite`, ...access.battles.map(id => `/battle/${id}`)].includes(pathname.replace(/\/$/, ""));
}