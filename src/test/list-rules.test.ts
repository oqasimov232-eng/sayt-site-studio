import { expect, it } from "vitest";
import { CHAT_MIN_LEVEL, CHAT_PAGE_SIZE, BAG_PAGE_SIZE, newestFirst, paginate, invitationLocked } from "@/lib/list-rules";
import { PAGE_SIZE, pageSlice } from "@/components/list-pager";
it("pages avatars ten at a time without duplicates", () => {
  const avatars = Array.from({ length: 21 }, (_, i) => i);
  expect(PAGE_SIZE).toBe(10);
  expect(pageSlice(avatars, 0)).toEqual([0,1,2,3,4,5,6,7,8,9]);
  expect(pageSlice(avatars, 1)).toEqual([10,11,12,13,14,15,16,17,18,19]);
  expect(pageSlice(avatars, 2)).toEqual([20]);
});
it("requires chat level 3", () => expect(CHAT_MIN_LEVEL).toBe(3));
it("keeps chat pages at 10 messages", () => { const rows = Array.from({ length: 31 }, (_, i) => i); expect(CHAT_PAGE_SIZE).toBe(10); expect(paginate(rows, 2, CHAT_PAGE_SIZE).rows).toEqual(rows.slice(10, 20)); });
it("keeps combined inventory pages at 8 entries", () => { expect(BAG_PAGE_SIZE).toBe(8); expect(paginate(Array.from({ length: 17 }, (_, i) => i), 2, BAG_PAGE_SIZE)).toEqual({ rows: [8,9,10,11,12,13,14,15], page: 2, pages: 3 }); });
it("sorts stones with equipment by the latest arrival", () => { const rows = [{ id: "sword", created_at: "2026-11-20T10:00:00Z" }, { id: "stone", created_at: "2026-11-22T10:00:00Z" }, { id: "returned", created_at: "2026-11-19T10:00:00Z", bagged_at: "2026-11-23T10:00:00Z" }]; expect(newestFirst(rows).map(r => r.id)).toEqual(["returned", "stone", "sword"]); });
it("locks unanswered invitations", () => expect(invitationLocked("pending")).toBe(true));
it("unlocks invitations after refusal", () => expect(invitationLocked("declined")).toBe(false));
it("does not re-invite accepted players", () => expect(invitationLocked("accepted")).toBe(true));