import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { createBatcher } from "@/lib/smileys-data";

describe("smiley image batching", () => {
  it("loads every smiley of a page with one request", async () => {
    const load = vi.fn(async (ids: string[]) => new Map(ids.filter(id => id !== "gone").map(id => [id, `img-${id}`])));
    const get = createBatcher(load, "");
    const result = await Promise.all([get("a"), get("b"), get("a"), get("gone")]);
    expect(result).toEqual(["img-a", "img-b", "img-a", ""]);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith(["a", "b", "gone"]);
    await get("c");
    expect(load).toHaveBeenCalledTimes(2);
  });
  it("passes a failed request to every waiting smiley", async () => {
    const get = createBatcher<string>(async () => { throw new Error("x"); }, "");
    const settled = await Promise.allSettled([get("a"), get("b")]);
    expect(settled.map(s => s.status)).toEqual(["rejected", "rejected"]);
  });
});
