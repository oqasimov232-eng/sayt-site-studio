import type { QueryClient } from "@tanstack/react-query";
import type { OwnedItem } from "./items-data";

/** Apply a server-confirmed equip locally; secondary reads never delay its receipt. */
export function completeBagEquip(cache: QueryClient, userId: string, id: string) {
  const key = ["owned", userId];
  void cache.cancelQueries({ queryKey: key }).catch(() => {});
  cache.setQueryData<OwnedItem[]>(key, rows => {
    const selected = rows?.find(row => row.id === id);
    if (!rows || !selected) return rows;
    return rows.map(row => row.id === id
      ? { ...row, equipped: true }
      : row.equipped && row.item.slot === selected.item.slot
        ? { ...row, equipped: false }
        : row);
  });
  cache.setQueryData<{ id: string; equipped: boolean; item: { slot: string } }[]>([...key, "bag"], rows => {
    const selected = rows?.find(row => row.id === id);
    if (!rows || !selected) return rows;
    return rows.map(row => row.id === id ? { ...row, equipped: true } : row.equipped && row.item.slot === selected.item.slot ? { ...row, equipped: false } : row);
  });
  const rows = cache.getQueryData<OwnedItem[]>(key);
  if (rows) cache.setQueryData<OwnedItem[]>([...key, "equipped"], rows.filter(row => row.equipped));
  void cache.invalidateQueries({ queryKey: key, refetchType: "none" }).catch(() => {});
  void cache.invalidateQueries({ queryKey: ["profile", userId] }).catch(() => {});
  void cache.invalidateQueries({ queryKey: ["sysmsg", userId] }).catch(() => {});
}
