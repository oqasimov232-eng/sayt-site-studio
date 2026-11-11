import { describe, it, expect } from "vitest";
import { clanCost, clanCreateSchema, clanInitialCapacity, clanMaxCapacity, expansionCost } from "@/lib/clan-rules";
describe("Clan rules", () => {
  it("creation costs 500 Brilliant", () => expect(clanCost).toBe(500));
  it("accepts names of 5–20 characters only", () => { expect(clanCreateSchema.safeParse({ name: "1234", about: "" }).success).toBe(false); expect(clanCreateSchema.safeParse({ name: "12345", about: "" }).success).toBe(true); expect(clanCreateSchema.safeParse({ name: "x".repeat(20), about: "" }).success).toBe(true); expect(clanCreateSchema.safeParse({ name: "x".repeat(21), about: "" }).success).toBe(false); });
  it("starts at six member places", () => expect(clanInitialCapacity).toBe(6));
  it("charges 20 Brilliant per new place", () => expect(expansionCost(6, 3)).toBe(60));
  it("caps capacity at twenty", () => { expect(clanMaxCapacity).toBe(20); expect(expansionCost(19, 1)).toBe(20); expect(expansionCost(19, 2)).toBeNull(); });
});