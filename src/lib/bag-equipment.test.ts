import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { completeBagEquip } from "./bag-equipment";
import type { OwnedItem } from "./items-data";

const item = (id: string, slot: string, equipped = false) => ({ id, equipped, item: { slot } }) as OwnedItem;

describe("confirmed bag equipment", () => {
  it("equips the selected item and returns the replaced item immediately without waiting for reads", () => {
    const cache = new QueryClient();
    const key = ["owned", "player"];
    cache.setQueryData(key, [item("old-sword", "sword", true), item("new-sword", "sword"), item("armor", "armor", true)]);
    cache.setQueryData([...key, "bag"], [item("old-sword", "sword", true), item("new-sword", "sword")]);
    cache.setQueryData(["owned", "other-player"], [item("other", "sword")]);
    const refresh = vi.spyOn(cache, "invalidateQueries").mockReturnValue(new Promise<void>(() => {}));

    expect(completeBagEquip(cache, "player", "new-sword")).toBeUndefined();
    expect(cache.getQueryData<OwnedItem[]>(key)?.map(row => [row.id, row.equipped])).toEqual([
      ["old-sword", false], ["new-sword", true], ["armor", true],
    ]);
    expect(cache.getQueryData<OwnedItem[]>([...key, "bag"])?.map(row => [row.id, row.equipped])).toEqual([["old-sword", false], ["new-sword", true]]);
    expect(cache.getQueryData([...key, "equipped"])).toBeUndefined();
    expect(cache.getQueryData(["owned", "other-player"])).toEqual([item("other", "sword")]);
    expect(refresh).toHaveBeenCalledWith({ queryKey: key, refetchType: "none" });
  });
});
