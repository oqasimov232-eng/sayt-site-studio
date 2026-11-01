import { describe, expect, it } from "vitest";
import { validateRegistration } from "@/lib/registration";
import { loginEmail } from "@/lib/login-email";

describe("Nickname registration", () => {
  it("allows nicknames up to 15 characters and rejects longer ones", () => {
    expect(validateRegistration("a".repeat(15), "abcdef")).toBeNull();
    expect(validateRegistration("a".repeat(16), "abcdef")).not.toBeNull();
  });
  it("allows passwords up to 20 characters and rejects longer ones", () => {
    expect(validateRegistration("player", "a".repeat(20))).toBeNull();
    expect(validateRegistration("player", "a".repeat(21))).not.toBeNull();
  });
  it("uses the same internal identifier for nickname registration and login", () => {
    expect(loginEmail(" Player*1 ")).toBe("playerx421@qanli.local");
    expect(loginEmail(" Player*1 ")).toBe(loginEmail("player*1"));
  });
});