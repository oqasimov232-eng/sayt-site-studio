export function prioritizeCurrentPlayer<T extends { user_id: string }>(players: readonly T[], userId: string): T[] {
  const current = players.find(player => player.user_id === userId);
  return current ? [current, ...players.filter(player => player.user_id !== userId)] : [...players];
}
