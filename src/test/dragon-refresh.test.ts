import { QueryClient } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { applyDragonShot, applyDragonSnapshot, createDragonInteractionGate, dragonBackgroundInterval, dragonManualRefresh, dragonSelectionAfter } from "../lib/dragon-refresh";
import type { DragonData } from "../lib/dragon-rules";

const snapshot: DragonData = {
  is_open: true, groups: [], members: [], chat: [], rewards: [],
  group: { id: "group", name: "Group", leader_id: "player", hp: 499800, status: "active", created_at: "2026-11-21T17:00:00Z" },
  own: { group_id: "group", user_id: "player", hp: 2000, damage: 200, spent: 0, active: true, hint: "<svg />", instruction: "Yaxınlaşıb ox-u atın", version: 1 },
};

it("merges a light shot immediately while preserving chat, rewards and other groups without reads", () => {
  const cache = new QueryClient();
  const original = { ...snapshot, chat: [{ id: "chat", body: "Salam", user_id: "player", login: "Test", level: 5, side: "insan", created_at: "2026-12-10" }], rewards: [{ box: 1, reward_name: "Əşya", created_at: "2026-12-10" }] };
  cache.setQueryData(["dragon", "player", "group"], original);
  const refetch = vi.spyOn(cache, "invalidateQueries");
  applyDragonShot(cache, "player", "group", { group: snapshot.group, own: snapshot.own, members: snapshot.members });
  const updated = cache.getQueryData<DragonData>(["dragon", "player", "group"]);
  expect(updated?.own?.damage).toBe(200);
  expect(updated?.chat).toEqual(original.chat);
  expect(updated?.rewards).toEqual(original.rewards);
  expect(refetch).not.toHaveBeenCalled();
  cache.clear();
});

it("returns to the first position after a confirmed shot", () => {
  for (const selected of [0, 1, 2, 3]) expect(dragonSelectionAfter("shoot", selected)).toBe(0);
});

it("returns to the first position after a manual refresh without resetting on chat", () => {
  for (const selected of [1, 2, 3]) {
    expect(dragonSelectionAfter("refresh", selected)).toBe(0);
    expect(dragonSelectionAfter("chat", selected)).toBe(selected);
  }
});

it("blocks refresh and duplicate shots while a player's shot is pending", () => {
  const gate = createDragonInteractionGate();
  expect(gate.begin()).toBe(true);
  expect(gate.begin()).toBe(false);
  expect(gate.begin()).toBe(false);
  gate.end();
  expect(gate.begin()).toBe(true);
});

it("allows another player to act without waiting for this player's interaction", () => {
  const first = createDragonInteractionGate();
  const second = createDragonInteractionGate();
  expect(first.begin()).toBe(true);
  expect(second.begin()).toBe(true);
});

it("disables automatic Dragon refresh by timer, window focus and reconnect", () => {
  expect(dragonManualRefresh.staleTime).toBe(Infinity);
  expect(dragonManualRefresh.refetchOnMount).toBe(false);
  expect(dragonManualRefresh.refetchInterval).toBe(false);
  expect(dragonManualRefresh.refetchOnWindowFocus).toBe(false);
  expect(dragonManualRefresh.refetchOnReconnect).toBe(false);
});

it("stops unrelated combat polling inside Dragon rooms without changing other pages", () => {
  for (const interval of [3000, 5000, 10000, 15000, 30000]) {
    expect(dragonBackgroundInterval("/castles/dragon/room/group", interval)).toBe(false);
    expect(dragonBackgroundInterval("/castles/dragon/room/group/invite", interval)).toBe(false);
    expect(dragonBackgroundInterval("/game", interval)).toBe(interval);
  }
});

it("applies confirmed damage and next instruction without a second fetch or changing another player", async () => {
  const cache = new QueryClient();
  const read = vi.fn(async () => snapshot);
  await cache.fetchQuery({ queryKey: ["dragon", "player", "group"], queryFn: read });
  cache.setQueryData(["dragon", "other", "group"], { marker: 1 });
  await applyDragonSnapshot(cache, "player", "group", snapshot);
  expect(read).toHaveBeenCalledTimes(1);
  expect(cache.getQueryData<DragonData>(["dragon", "player", "group"])?.own).toMatchObject({ damage: 200, version: 1, hint: "<svg />" });
  expect(cache.getQueryData(["dragon-access", "player"])).toBe("group");
  expect(cache.getQueryData(["dragon", "other", "group"])).toEqual({ marker: 1 });
  cache.clear();
});

it("clears departure membership only after a confirmed finished fight", async () => {
  const cache = new QueryClient();
  await applyDragonSnapshot(cache, "player", "group", { ...snapshot, group: snapshot.group ? { ...snapshot.group, hp: 0, status: "won" } : null, own: snapshot.own ? { ...snapshot.own, active: false } : null });
  expect(cache.getQueryData(["dragon-access", "player"])).toBeNull();
  cache.clear();
});

it("prevents a slow pre-shot poll from overwriting the confirmed next version", async () => {
  const cache = new QueryClient();
  let finish: ((data: DragonData) => void) | undefined;
  const stale = cache.fetchQuery({ queryKey: ["dragon", "player", "group"], queryFn: () => new Promise<DragonData>(resolve => { finish = resolve; }) }).catch(() => {});
  await applyDragonSnapshot(cache, "player", "group", snapshot);
  finish?.({ ...snapshot, own: snapshot.own ? { ...snapshot.own, version: 0, damage: 0 } : null });
  await stale;
  expect(cache.getQueryData<DragonData>(["dragon", "player", "group"])?.own?.version).toBe(1);
  cache.clear();
});