import { describe, expect, it } from "vitest";
import { entryScript, shouldReload } from "@/lib/version-check";

describe("version check", () => {
  it("reads the entry script from published HTML", () => {
    expect(entryScript('<link href="/assets/a-1.js"><script type="module" async="" src="/assets/index-QRKKOKCy.js"></script>')).toBe("/assets/index-QRKKOKCy.js");
    expect(entryScript("<html></html>")).toBeNull();
  });
  it("reloads only for a different build, once", () => {
    expect(shouldReload("/assets/index-A.js", "/assets/index-B.js", null)).toBe(true);
    expect(shouldReload("/assets/index-A.js", "/assets/index-A.js", null)).toBe(false);
    expect(shouldReload("/assets/index-A.js", "/assets/index-B.js", "/assets/index-B.js")).toBe(false);
    expect(shouldReload(null, "/assets/index-B.js", null)).toBe(false);
    expect(shouldReload("/assets/index-A.js", null, null)).toBe(false);
  });
});
