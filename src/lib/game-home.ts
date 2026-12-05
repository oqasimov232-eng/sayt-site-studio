/** Resolve shared navigation from already-confirmed guard state; never fetch on a tap. */
export function gameHome(pvpRoom: string | null, groupRoom: string | null) {
  if (pvpRoom) return { to: "/pvp/$id" as const, params: { id: pvpRoom } };
  if (groupRoom) return { to: "/groups/$id" as const, params: { id: groupRoom } };
  return { to: "/game" as const, params: {} };
}

export const canShowOwnBag = (caller: string, target: string) => caller === target;