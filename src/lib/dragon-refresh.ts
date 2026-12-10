import type { QueryClient } from "@tanstack/react-query";
import type { DragonData, DragonShotSnapshot } from "./dragon-rules";

export function dragonSelectionAfter(action: string, selected: number): number {
  return action === "shoot" || action === "refresh" ? 0 : selected;
}

// One player's manual refresh and action must never overlap.
export function createDragonInteractionGate() {
  let active = false;
  return {
    begin() {
      if (active) return false;
      active = true;
      return true;
    },
    end() { active = false; },
  };
}

export const dragonManualRefresh = {
  staleTime: Infinity,
  refetchOnMount: false,
  refetchInterval: false,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
} as const;

// Other battle guards still check entry/departure, but never poll inside Dragon.
export function dragonBackgroundInterval(pathname: string, interval: number): number | false {
  return pathname.startsWith("/castles/dragon/room/") ? false : interval;
}

// Only server-confirmed state updates a shot. Cancel older polls before applying it.
export async function applyDragonSnapshot(cache: QueryClient, userId: string, groupId: string, snapshot: DragonData) {
  await cache.cancelQueries({ queryKey: ["dragon", userId] });
  await cache.invalidateQueries({ queryKey: ["dragon", userId], refetchType: "none" });
  cache.setQueryData(["dragon", userId, groupId], snapshot);
  cache.setQueryData(["dragon-access", userId], snapshot.own?.active && snapshot.group?.status === "active" ? groupId : null);
}

// Merge only confirmed combat values; chat, boxes and entry lists remain cached.
export function applyDragonShot(cache: QueryClient, userId: string, groupId: string, shot: DragonShotSnapshot) {
  cache.setQueryData<DragonData>(["dragon", userId, groupId], previous => previous ? { ...previous, ...shot } : undefined);
  cache.setQueryData(["dragon-access", userId], shot.own?.active && shot.group?.status === "active" ? groupId : null);
}