import { describe, expect, it } from "vitest";
import { canModerate, staffRoleLabel } from "@/lib/staff-rules";

describe("Otaq Nəzarətçisi", () => {
  it("yalnız administrator və otaq nəzarətçisi nəzarət linklərini görür", () => {
    expect(canModerate(["room_moderator"])).toBe(true);
    expect(canModerate(["admin"])).toBe(true);
    expect(canModerate(["user"])).toBe(false);
    expect(canModerate([])).toBe(false);
  });
  it("rütbə adı ləqəbin qarşısında yazılır", () => {
    expect(staffRoleLabel("room_moderator")).toBe("Otaq Nəzarətçisi");
    expect(staffRoleLabel("user")).toBe("");
  });
});
