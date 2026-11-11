import { describe, expect, it } from "vitest";
import { isAdminPosition, positionLabel, positionClass } from "@/lib/player-position";

describe("Administrator position", () => {
  it("keeps vampire separate from neutral after position changes", () => { expect(positionClass("vampir")).toBe("game-vampire-name"); expect(positionClass("neytral")).toBe("game-neutral-name"); expect(positionClass("insan")).toBe("game-player-name"); });
  it("allows neutral in addition to existing positions but rejects unknown values", () => {
    expect(isAdminPosition("neytral")).toBe(true);
    expect(isAdminPosition("insan")).toBe(true);
    expect(isAdminPosition("vampir")).toBe(true);
    expect(isAdminPosition("admin")).toBe(false);
  });
  it("identifies neutral separately from human and vampire", () => {
    expect(positionLabel("neytral")).toBe("Neytral");
    expect(positionLabel("insan")).toBe("İnsan");
    expect(positionLabel("vampir")).toBe("Vampir");
  });
});