import { expect, it } from "vitest";
import { createClickLimiter } from "@/lib/click-limiter";

it("allows 15 clicks in one second and trips on the 16th", () => {
  const l = createClickLimiter();
  for (let i = 0; i < 15; i++) expect(l.hit(i * 10)).toBe("ok");
  expect(l.hit(150)).toBe("trip");
});
it("drops clicks for 5 seconds after a trip, then allows again", () => {
  const l = createClickLimiter();
  for (let i = 0; i < 16; i++) l.hit(i);
  expect(l.hit(4000)).toBe("blocked");
  expect(l.hit(5016)).toBe("ok");
});
it("never trips for 15 clicks per second spread over time", () => {
  const l = createClickLimiter();
  for (let i = 0; i < 45; i++) expect(l.hit(i * 67)).toBe("ok");
});
it("keeps a server-confirmed 30-minute block until its deadline", () => {
  const l = createClickLimiter();
  l.blockUntil(30 * 60_000);
  expect(l.hit(30 * 60_000 - 1)).toBe("blocked");
  expect(l.hit(30 * 60_000)).toBe("ok");
});
it("does not carry a player's block to another account", () => {
  const l = createClickLimiter();
  l.blockUntil(30 * 60_000);
  l.reset();
  expect(l.hit(10)).toBe("ok");
});
