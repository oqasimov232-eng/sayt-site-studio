import { describe, expect, it } from "vitest";
import { ANNOUNCEMENT_MAX, cleanAnnouncement, visibleAnnouncement } from "@/lib/announcement-rules";

describe("admin announcement", () => {
  it("hides for good once that player pressed Oxudum", () => {
    const a = { id: "1", body: "Yenilik" };
    expect(visibleAnnouncement(a, new Set())).toEqual(a);
    expect(visibleAnnouncement(a, new Set(["1"]))).toBeNull();
  });
  it("shows a newer announcement again", () => {
    expect(visibleAnnouncement({ id: "2", body: "Təzə" }, new Set(["1"]))?.id).toBe("2");
  });
  it("shows nothing when there is no announcement", () => {
    expect(visibleAnnouncement(null, new Set())).toBeNull();
  });
  it("trims the text and caps its length", () => {
    expect(cleanAnnouncement("  salam \n")).toBe("salam");
    expect(cleanAnnouncement("a".repeat(ANNOUNCEMENT_MAX + 50))).toHaveLength(ANNOUNCEMENT_MAX);
  });
});
