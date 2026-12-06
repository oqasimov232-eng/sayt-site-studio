// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { markYolkaNoticeRead, yolkaNoticeHidden, yolkaNoticeRead } from "@/lib/yolka-notice";

describe("New Year announcement", () => {
  beforeEach(() => window.localStorage.clear());
  it("stays for everyone until that player presses Oxudum", () => {
    expect(yolkaNoticeHidden("a")).toBe(false);
    markYolkaNoticeRead("a");
    expect(yolkaNoticeHidden("a")).toBe(true);
    expect(yolkaNoticeRead("a")).toBe(true);
    expect(yolkaNoticeHidden("b")).toBe(false);
  });
});
