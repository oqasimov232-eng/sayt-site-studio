import { describe, expect, it } from "vitest";
import { mobNameClass } from "@/lib/mob-name";

describe("mob name colors", () => {
  it("vampire mobs are red", () => {
    expect(mobNameClass("Vampir-Qan")).toBe("game-mob-vampire");
    expect(mobNameClass("vampir")).toBe("game-mob-vampire");
    expect(mobNameClass("Night-VAMPIR")).toBe("game-mob-vampire");
  });
  it("other mobs keep the default color", () => {
    expect(mobNameClass("Gray-Wolf")).toBe("");
    expect(mobNameClass("Green-Lion")).toBe("");
    expect(mobNameClass(null)).toBe("");
    expect(mobNameClass(undefined)).toBe("");
  });
});
