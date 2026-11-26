import { describe, expect, it } from "vitest";
import { itemFinder } from "@/lib/item-finder";

describe("item finder provenance", () => {
  it("identifies the original mob finder, not the current owner", () => {
    expect(itemFinder("original-finder-id", "Nicat", 34000)).toBe("Nicat");
  });
  it("labels a shop-bought item as coming from the central shop", () => {
    expect(itemFinder(null, "Buyer", 34000)).toBe("Mərkəz dükan");
  });
  it("labels a catalog item with a shop price as central shop", () => {
    expect(itemFinder(null, "", 500)).toBe("Mərkəz dükan");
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
