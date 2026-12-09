import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { completeBagSale } from "./bag-sale";

describe("confirmed bag sales", () => {
  it.each(["item", "stone"] as const)("removes the confirmed %s immediately without waiting for reads", kind => {
    const cache = new QueryClient();
    const key = [kind === "item" ? "owned" : "consumables-owned", "seller"];
    cache.setQueryData(key, [{ id: "sold" }, { id: "keep" }]);
    cache.setQueryData([key[0], "other-player"], [{ id: "sold" }]);
    const refresh = vi.spyOn(cache, "invalidateQueries").mockReturnValue(new Promise<void>(() => {}));
    expect(completeBagSale(cache, "seller", kind, "sold")).toBeUndefined();
    expect(cache.getQueryData(key)).toEqual([{ id: "keep" }]);
    expect(cache.getQueryData([key[0], "other-player"])).toEqual([{ id: "sold" }]);
    expect(refresh).toHaveBeenCalledWith({ queryKey: key, refetchType: "none" });
  });

  it("does not invent gold and refreshes the real balance independently", () => {
    const cache = new QueryClient();
    cache.setQueryData(["profile", "seller"], { gold: 1234 });
    const refresh = vi.spyOn(cache, "invalidateQueries").mockResolvedValue();
    completeBagSale(cache, "seller", "item", "sold");
    expect(cache.getQueryData(["profile", "seller"])).toEqual({ gold: 1234 });
    expect(refresh).toHaveBeenCalledWith({ queryKey: ["profile", "seller"] });
    expect(refresh).toHaveBeenCalledWith({ queryKey: ["sysmsg", "seller"] });
  });
});