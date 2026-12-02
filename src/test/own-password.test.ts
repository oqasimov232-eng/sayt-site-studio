import { expect, it } from "vitest";
import { ownPasswordInput } from "@/lib/own-password";

it("accepts a simple password and keeps the 6-20 length limits", () => {
  expect(ownPasswordInput.safeParse({ password: "123456" }).success).toBe(true);
  expect(ownPasswordInput.safeParse({ password: "12345" }).success).toBe(false);
  expect(ownPasswordInput.safeParse({ password: "1".repeat(21) }).success).toBe(false);
});
