import { describe, expect, it } from "vitest";
import { itemFinder } from "@/lib/item-finder";

describe("item finder provenance", () => {
  it("identifies the original mob finder, not the current owner", () => {
    expect(itemFinder("original-finder-id", "Nicat", 34000)).toBe("Nicat");
  });
  it("preserves Force as the finder of shop-bought items", () => {
    expect(itemFinder(null, "Buyer", 34000)).toBe("Force");
  });
  it("preserves Force as the finder of catalog items", () => {
    expect(itemFinder(null, "", 500)).toBe("Force");
  });
  it("keeps unpriced starter items as Force", () => {
    expect(itemFinder(null, "Buyer", 0)).toBe("Force");
    expect(itemFinder(null, "Buyer", null)).toBe("Force");
    expect(itemFinder(null, "Buyer")).toBe("Force");
  });
  it("does not mislabel an unavailable finder as a shop item", () => {
    expect(itemFinder("deleted-finder-id", null, 34000)).toBe("—");
  });
});
