import { describe, expect, it } from "vitest";
import { chatItemInput, isSharedItemPath, splitItemCodes } from "./chat-item-rules";
import { pvpAllowsPath } from "./pvp-rules";

describe("chat numeric references", () => {
  it("permits message-linked item views during group or attack battles without permitting other battles", () => {
    expect(isSharedItemPath("/shared-item/123")).toBe(true);
    expect(pvpAllowsPath("one", "/shared-item/123")).toBe(true);
    expect(pvpAllowsPath("one", "/pvp/two")).toBe(false);
    expect(isSharedItemPath("/shared-item/123/anything")).toBe(false);
  });
  it("recognizes item, diamond and potion numeric IDs in brackets", () => {
    expect(splitItemCodes("[123] [1100000] [1100001]").filter(p => p.no).map(p => p.no)).toEqual(["123", "1100000", "1100001"]);
  });
  it("keeps markup and invalid IDs as literal text", () => {
    expect(splitItemCodes("<b>[abc]</b> [1234567890123456]")).toEqual([{ text: "<b>[abc]</b> [1234567890123456]" }]);
  });
  it("normalizes leading zeros", () => {
    expect(splitItemCodes("[00123]")).toEqual([{ text: "[00123]", no: "123" }]);
  });
  it("rejects oversized batches and nonnumeric detail IDs", () => {
    expect(chatItemInput.safeParse({ messages: Array(16).fill("00000000-0000-4000-8000-000000000001") }).success).toBe(false);
    expect(chatItemInput.safeParse({ messages: [], detail: "abc" }).success).toBe(false);
  });
});