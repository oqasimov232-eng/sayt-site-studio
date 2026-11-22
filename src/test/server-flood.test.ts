import { expect, test } from "vitest";
import { serverFloodHit } from "@/lib/server-flood";
test("21st server call within one second is blocked", () => {
  for (let i = 0; i < 20; i++) expect(serverFloodHit("k", 1000 + i)).toBe("ok");
  expect(serverFloodHit("k", 1030)).toBe("trip");
});
