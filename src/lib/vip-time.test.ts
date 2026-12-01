import { expect, test } from "vitest";
import { vipTimeLeft } from "./vip-time";

test("VIP qalan vaxt gün və saat kimi göstərilir", () => {
  const now = Date.parse("2026-12-01T10:00:00Z");
  expect(vipTimeLeft("2026-12-04T15:30:00Z", now)).toEqual({ days: 3, hours: 5 });
  expect(vipTimeLeft(null, now)).toEqual({ days: 0, hours: 0 });
  expect(vipTimeLeft("2026-11-30T10:00:00Z", now)).toEqual({ days: 0, hours: 0 });
});
