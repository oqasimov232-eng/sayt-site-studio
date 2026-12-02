import { describe, expect, it } from "vitest";
import { browserEntryBlocks } from "@/lib/browser-entry";

describe("browser entry warning", () => {
  it("holds game pages behind the warning", () => {
    expect(browserEntryBlocks("/game")).toBe(true);
    expect(browserEntryBlocks("/chat")).toBe(true);
  });
  it("keeps sign-in and the password page reachable", () => {
    expect(browserEntryBlocks("/")).toBe(false);
    expect(browserEntryBlocks("/auth")).toBe(false);
    expect(browserEntryBlocks("/settings")).toBe(false);
  });
});
