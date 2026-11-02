export const renameCost = 50;
export function renameBalanceError(brilliant: number) {
  return brilliant < renameCost ? "Ləqəb dəyişmək üçün 50 Brilliant lazımdır" : null;
}
export function canSwapSide(a: { id: string; level: number; side: string }, b: { id: string; level: number; side: string }) {
  return a.id !== b.id && a.level === b.level && a.side !== b.side && ["insan", "vampir"].includes(a.side) && ["insan", "vampir"].includes(b.side);
}