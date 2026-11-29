import { describe, expect, it } from "vitest";
import { shopLevels } from "./items-data";

describe("dükan mərhələ icazələri", () => {
  it("1-ci səviyyə oyunçuya yalnız 1 və 2-ci mərhələləri açır", () => {
    expect(shopLevels(1)).toEqual([1, 2]);
  });

  it("1-ci səviyyə oyunçu üçün əl ilə yazılan 15-ci mərhələ icazəli deyil", () => {
    expect(shopLevels(1).includes(15)).toBe(false);
  });
});
