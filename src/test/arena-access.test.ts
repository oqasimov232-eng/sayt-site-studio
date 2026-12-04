import { describe, expect, it } from "vitest";
import { arenaLevelAllowed } from "@/lib/arena-access";

describe("Royal Castle access", () => {
  it("opens at level 4 and excludes lower or missing levels", () => {
    expect(arenaLevelAllowed(3)).toBe(false);
    expect(arenaLevelAllowed(4)).toBe(true);
    expect(arenaLevelAllowed(5)).toBe(true);
    expect(arenaLevelAllowed(null)).toBe(false);
  });
});