import { describe, expect, it } from "vitest";
import { itemFinder } from "@/lib/item-finder";

describe("item finder provenance", () => {
  it("identifies the original mob finder, not the current owner", () => {
    expect(itemFinder("original-finder-id", "Nicat")).toBe("Nicat");
  });
  it("identifies central-shop origin as Force", () => {
    expect(itemFinder(null, "Buyer")).toBe("Force");
  });
  it("does not mislabel an unavailable finder as a shop item", () => {
    expect(itemFinder("deleted-finder-id", null)).toBe("—");
  });
});