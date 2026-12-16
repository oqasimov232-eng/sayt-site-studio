export function orderOnlinePlayers<T extends { user_id: string; last_seen: string }>(players: readonly T[]): T[] {
  return [...players].sort((a, b) => Date.parse(b.last_seen) - Date.parse(a.last_seen) || a.user_id.localeCompare(b.user_id));
}

export function updateOnlinePresence<T extends { user_id: string; last_seen: string }>(players: readonly T[], userId: string, lastSeen: string): T[] {
  return orderOnlinePlayers(players.map(player => player.user_id === userId && Date.parse(lastSeen) > Date.parse(player.last_seen)
    ? { ...player, last_seen: lastSeen } : player));
}
