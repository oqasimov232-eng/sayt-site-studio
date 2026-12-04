export const ARENA_MIN_LEVEL = 4;
export const arenaLevelAllowed = (level: number | null | undefined) =>
  typeof level === "number" && level >= ARENA_MIN_LEVEL;