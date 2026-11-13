import { afterEach, describe, expect, it, vi } from "vitest";
import { activityExpired, activityKey, watchPlayerActivity } from "@/lib/player-activity";
import { playerIsOnline } from "@/lib/game-time";

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); localStorage.clear(); });
describe("Ten-minute player activity", () => {
  it("keeps a departed player online until exactly ten minutes", () => {
    const seen = "2026-11-12T20:21:00Z";
    expect(playerIsOnline(seen, Date.parse(seen) + 599999)).toBe(true);
    expect(playerIsOnline(seen, Date.parse(seen) + 600000)).toBe(false);
  });
  it("expires an open idle page after ten minutes, not earlier", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-11-12T20:21:00Z"));
    const expire = vi.fn(); const watcher = watchPlayerActivity("one", expire);
    vi.advanceTimersByTime(599000); expect(expire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000); expect(expire).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(30000); expect(expire).toHaveBeenCalledTimes(1);
    watcher.stop();
  });
  it("does not count automatic visibility, focus or scripted events as real activity", () => {
    vi.useFakeTimers(); vi.setSystemTime(1000000);
    const expire = vi.fn(); const watcher = watchPlayerActivity("one", expire);
    vi.advanceTimersByTime(300000);
    document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("pointermove"));
    expect(watcher.idleMs()).toBe(300000);
    vi.advanceTimersByTime(300000); expect(expire).toHaveBeenCalledTimes(1); watcher.stop();
  });
  it("retains inactivity across route remounts and reloads", () => {
    vi.useFakeTimers(); vi.setSystemTime(1000000);
    const expire = vi.fn(); const first = watchPlayerActivity("one", expire);
    vi.advanceTimersByTime(540000); first.stop();
    const second = watchPlayerActivity("one", expire);
    expect(second.idleMs()).toBe(540000);
    vi.advanceTimersByTime(60000); expect(expire).toHaveBeenCalledTimes(1); second.stop();
  });
  it("shares genuine activity from another tab without expiring an active player", () => {
    vi.useFakeTimers(); vi.setSystemTime(1000000);
    const expire = vi.fn(); const watcher = watchPlayerActivity("one", expire);
    vi.advanceTimersByTime(540000); localStorage.setItem(activityKey("one"), String(Date.now()));
    window.dispatchEvent(new Event("storage")); vi.advanceTimersByTime(60000);
    expect(expire).not.toHaveBeenCalled(); expect(watcher.idleMs()).toBe(60000); watcher.stop();
  });
  it("detects expiry immediately when a suspended tab resumes", () => {
    vi.useFakeTimers(); vi.setSystemTime(1000000);
    const expire = vi.fn(); const watcher = watchPlayerActivity("one", expire);
    vi.setSystemTime(1600000); window.dispatchEvent(new Event("focus"));
    expect(expire).toHaveBeenCalledTimes(1); expect(activityExpired(1000000, 1599999)).toBe(false); watcher.stop();
  });
  it("resumes on genuine input after fifteen minutes without losing remembered storage", () => {
    vi.useFakeTimers(); vi.setSystemTime(1000000);
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    const listeners = vi.spyOn(document, "addEventListener");
    const expire = vi.fn(); const resume = vi.fn();
    localStorage.setItem("remembered-session", "retained");
    const watcher = watchPlayerActivity("one", expire, localStorage, resume);
    vi.advanceTimersByTime(900000);
    expect(expire).toHaveBeenCalledTimes(1);
    expect(watcher.idleMs()).toBe(900000);
    const handler = listeners.mock.calls.find(([name]) => name === "pointerdown")?.[1];
    if (typeof handler !== "function") throw new Error("Missing activity listener");
    handler.call(document, { isTrusted: true } as Event);
    expect(watcher.idleMs()).toBe(0);
    expect(resume).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("remembered-session")).toBe("retained");
    vi.advanceTimersByTime(600000);
    expect(expire).toHaveBeenCalledTimes(2);
    watcher.stop();
  });
  it("resumes an idle tab when another tab records genuine activity", () => {
    vi.useFakeTimers(); vi.setSystemTime(1000000);
    const expire = vi.fn(); const resume = vi.fn();
    const watcher = watchPlayerActivity("one", expire, localStorage, resume);
    vi.advanceTimersByTime(900000);
    localStorage.setItem(activityKey("one"), String(Date.now()));
    window.dispatchEvent(new Event("storage"));
    expect(watcher.idleMs()).toBe(0);
    expect(resume).toHaveBeenCalledTimes(1);
    watcher.stop();
  });
});