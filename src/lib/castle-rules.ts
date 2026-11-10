export const LIGHT_CASTLE = "The Castle of Light";
export function castleDirections(coordinate: number) {
  return { forward: coordinate < 900, back: coordinate > 1 };
}
export function castleMobMatches(playerLevel: number, mobLevel: number) {
  return playerLevel === mobLevel;
}