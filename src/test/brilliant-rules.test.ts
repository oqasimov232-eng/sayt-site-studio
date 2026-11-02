import { describe, expect, it } from "vitest";
import { brilliantTariff } from "@/lib/brilliant-rules";

describe("Brilliant tariff", () => {
  it("offers 100 Brilliant for 1 AZN as in the supplied reference", () => {
    expect(brilliantTariff).toEqual({ azn: 1, brilliant: 100 });
  });
});