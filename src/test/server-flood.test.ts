import { expect, test } from "vitest";
import { serverFloodHit } from "@/lib/server-flood";
test("16th server call within one second is blocked", () => {
  for (let i = 0; i < 15; i++) expect(serverFloodHit("k", 1000 + i)).toBe("ok");
  expect(serverFloodHit("k", 1030)).toBe("trip");
});
