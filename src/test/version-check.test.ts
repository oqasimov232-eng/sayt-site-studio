import { describe, expect, it } from "vitest";
import { entryScript, freshVersionUrl, reloadTries, shouldReload } from "@/lib/version-check";

describe("version check", () => {
  it("bypasses old HTML while retaining the player's exact page", () => {
    expect(freshVersionUrl("https://clan.az/pvp/12?round=3#hits", "new-1")).toBe("https://clan.az/pvp/12?round=3&_clan_build=new-1#hits");
    expect(freshVersionUrl("https://clan.az/?_clan_build=old", "new-2")).toBe("https://clan.az/?_clan_build=new-2");
  });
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
  it("counts reloads per build so a stale reload is retried", () => {
    expect(reloadTries(null, "/assets/index-B.js")).toBe(0);
    expect(reloadTries("/assets/index-B.js", "/assets/index-B.js")).toBe(1);
    expect(reloadTries("2|/assets/index-B.js", "/assets/index-B.js")).toBe(2);
    expect(reloadTries("3|/assets/index-A.js", "/assets/index-B.js")).toBe(0);
  });
});
