import { describe, expect, it } from "vitest";
import { isAdminPosition, positionLabel } from "@/lib/player-position";

describe("Administrator position", () => {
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