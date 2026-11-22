import { describe, expect, it, vi } from "vitest";
import { corePagePaths, createCodeWarmer, internalPage } from "../lib/route-warmup";

describe("code-only page preparation", () => {
  it("prepares the six main pages", () => {
    expect([...corePagePaths]).toEqual(["/game", "/bag", "/warrior", "/castles", "/mobs", "/chat"]);
  });
  it("deduplicates touch and background preparation", async () => {
    const load = vi.fn(async () => {});
    const warm = createCodeWarmer(load);
    await Promise.all([warm("/bag"), warm("/bag"), warm("/bag")]);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith("/bag");
  });
  it("allows another attempt after a failed download", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    const warm = createCodeWarmer(load);
    await warm("/chat");
    await warm("/chat");
    expect(load).toHaveBeenCalledTimes(2);
  });
  it("never prepares external links", () => {
    expect(internalPage("https://example.com/chat", "https://clan.az")).toBeNull();
    expect(internalPage("javascript:alert(1)", "https://clan.az")).toBeNull();
    expect(internalPage("/bag?view=items", "https://clan.az")).toBe("/bag");
  });
});