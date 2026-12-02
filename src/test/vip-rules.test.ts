import { describe, it, expect } from "vitest";
import { canUseMessageColor, vipPrice } from "../lib/vip-rules";
const now = Date.parse("2026-11-11T09:35:00Z");
describe("VIP message colors", () => {
  it("allows red, green, blue and orange for an active VIP", () => {
    for (const color of ["red", "green", "blue", "orange"]) expect(canUseMessageColor(color, "2026-11-12T09:35:00Z", now)).toBe(true);
  });
  it("rejects colored messages without VIP", () => {
    for (const color of ["red", "green", "blue", "orange"]) expect(canUseMessageColor(color, null, now)).toBe(false);
  });
  it("rejects colored messages exactly when VIP expires", () => {
    expect(canUseMessageColor("green", "2026-11-11T09:35:00Z", now)).toBe(false);
  });
  it("keeps normal messages available without VIP", () => {
    expect(canUseMessageColor("normal", null, now)).toBe(true);
  });
  it("rejects arbitrary color and HTML values", () => {
    expect(canUseMessageColor("<script>", "2026-11-12T09:35:00Z", now)).toBe(false);
  });
});
describe("VIP qiyməti", () => {
  it("günlük 150, aylıq 1200 Brilliantdır", () => { expect(vipPrice(1)).toBe(150); expect(vipPrice(30)).toBe(1200); });
});
