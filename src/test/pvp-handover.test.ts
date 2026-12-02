import { describe, expect, it } from "vitest";
import { pvpCanHandover } from "@/lib/pvp-rules";

describe("Döyüşçü dəyişmə", () => {
  it("öz zərbəsi seçilib rəqib gözləniləndə dəyişə bilir", () => {
    expect(pvpCanHandover(false, 0, true, false)).toBe(true);
  });
  it("dueldə dəyişmək olmaz", () => {
    expect(pvpCanHandover(true, 0, true, false)).toBe(false);
  });
  it("60 saniyəlik dəyişmə həddini saxlayır", () => {
    expect(pvpCanHandover(false, 1, true, false)).toBe(false);
    expect(pvpCanHandover(false, 60, false, false)).toBe(false);
  });
  it("hər iki zərbə hazırdırsa raundun həllini gözləyir", () => {
    expect(pvpCanHandover(false, 0, true, true)).toBe(false);
  });
});