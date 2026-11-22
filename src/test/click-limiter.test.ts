import { expect, it } from "vitest";
import { createClickLimiter } from "@/lib/click-limiter";

it("allows 8 clicks in one second and trips on the 9th", () => {
  const l = createClickLimiter();
  for (let i = 0; i < 8; i++) expect(l.hit(i * 10)).toBe("ok");
  expect(l.hit(90)).toBe("trip");
});
it("drops clicks for 5 seconds after a trip, then allows again", () => {
  const l = createClickLimiter();
  for (let i = 0; i < 9; i++) l.hit(i);
  expect(l.hit(4000)).toBe("blocked");
  expect(l.hit(5009)).toBe("ok");
});
it("never trips for 8 clicks per second spread over time", () => {
  const l = createClickLimiter();
  for (let i = 0; i < 40; i++) expect(l.hit(i * 130)).toBe("ok");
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
