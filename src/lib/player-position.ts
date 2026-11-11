export const adminPositions = ["insan", "vampir", "neytral"] as const;
export type AdminPosition = typeof adminPositions[number];
export function isAdminPosition(value: unknown): value is AdminPosition {
  return typeof value === "string" && adminPositions.some(position => position === value);
}
export function positionLabel(side: string) {
  return side === "neytral" ? "Neytral" : side === "vampir" ? "Vampir" : "İnsan";
}