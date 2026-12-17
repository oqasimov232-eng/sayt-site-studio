import type { QueryClient } from "@tanstack/react-query";

/** Apply only a server-confirmed deletion; secondary reads never delay its receipt. */
export function completeBagSale(cache: QueryClient, userId: string, kind: "item" | "stone", id: string) {
  const key = [kind === "item" ? "owned" : "consumables-owned", userId];
  void cache.cancelQueries({ queryKey: key }).catch(() => {});
  cache.setQueryData<{ id: string }[]>(key, rows => rows?.filter(row => row.id !== id));
  if (kind === "item") cache.setQueryData<{ id: string }[]>([...key, "bag"], rows => rows?.filter(row => row.id !== id));
  void cache.invalidateQueries({ queryKey: key, refetchType: "none" }).catch(() => {});
  if (kind === "item") {
    void cache.invalidateQueries({ queryKey: ["profile", userId] }).catch(() => {});
    void cache.invalidateQueries({ queryKey: ["sysmsg", userId] }).catch(() => {});
  }
}