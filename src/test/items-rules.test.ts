import { describe, expect, it } from "vitest";
import { shopLevels, sellPrice, bagCapacity } from "@/lib/items-data";

describe("item rules", () => {
  it("level 3 player sees shop levels 2, 3 and 4", () => expect(shopLevels(3)).toEqual([2, 3, 4]));
  it("level 1 player sees levels 1 and 2", () => expect(shopLevels(1)).toEqual([1, 2]));
  it("selling returns 50% of paid gold", () => expect(sellPrice(100)).toBe(50));
  it("bag holds 24 items", () => expect(bagCapacity).toBe(24));
});
