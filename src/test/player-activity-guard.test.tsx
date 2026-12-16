import { act, render, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PlayerActivityGuard } from "@/components/player-activity-guard";

const mocks = vi.hoisted(() => ({
  signOut: vi.fn(), navigate: vi.fn(), clear: vi.fn(),
  heartbeat: vi.fn().mockResolvedValue({}),
  setQueryData: vi.fn(), invalidateQueries: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => mocks.navigate }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: { id: "activity-test" } }),
  useQueryClient: () => mocks,
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => mocks.heartbeat }));
vi.mock("@/lib/game-time.functions", () => ({ gameHeartbeat: vi.fn() }));
vi.mock("@/components/player-access-recorder", () => ({ PlayerAccessRecorder: () => null }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signOut: mocks.signOut } } }));
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.clearAllMocks(); localStorage.clear(); });

it("sends presence at most once per twenty seconds during continuous real input", async () => {
  vi.useFakeTimers(); vi.setSystemTime(1000000);
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  const listeners = vi.spyOn(document, "addEventListener");
  render(<PlayerActivityGuard><div>Game</div></PlayerActivityGuard>);
  await act(async () => {});
  expect(mocks.heartbeat).toHaveBeenCalledTimes(1);
  const handlers = listeners.mock.calls.filter(([name]) => name === "pointermove").map(([, handler]) => handler);
  const tap = async () => {
    await act(async () => {
      for (const handler of handlers) {
        if (typeof handler === "function") handler.call(document, { isTrusted: true } as Event);
      }
    });
  };
  for (let second = 1; second < 20; second++) {
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    await tap();
  }
  expect(mocks.heartbeat).toHaveBeenCalledTimes(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  await tap();
  expect(mocks.heartbeat).toHaveBeenCalledTimes(2);
  expect(mocks.heartbeat).toHaveBeenLastCalledWith({ data: { idleMs: 0 } });
  await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
  expect(mocks.heartbeat).toHaveBeenCalledTimes(2);
});

it("keeps the session and page after fifteen idle minutes, then resumes presence on real input", async () => {
  vi.useFakeTimers(); vi.setSystemTime(1000000);
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  const listeners = vi.spyOn(document, "addEventListener");
  render(<PlayerActivityGuard><div>Game</div></PlayerActivityGuard>);
  await act(async () => {});
  await act(async () => { await vi.advanceTimersByTimeAsync(900000); });
  expect(mocks.signOut).not.toHaveBeenCalled();
  expect(mocks.navigate).not.toHaveBeenCalled();
  expect(mocks.clear).not.toHaveBeenCalled();
  const idleCalls = mocks.heartbeat.mock.calls.length;
  await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
  expect(mocks.heartbeat).toHaveBeenCalledTimes(idleCalls);
  const handler = listeners.mock.calls.find(([name]) => name === "pointerdown")?.[1];
  if (typeof handler !== "function") throw new Error("Missing activity listener");
  await act(async () => { handler.call(document, { isTrusted: true } as Event); });
  expect(mocks.heartbeat).toHaveBeenCalledTimes(idleCalls + 1);
  expect(mocks.heartbeat).toHaveBeenLastCalledWith({ data: { idleMs: 0 } });
});

it("records a real click after one second instead of waiting twenty seconds", async () => {
  vi.useFakeTimers(); vi.setSystemTime(1000000);
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  const listeners = vi.spyOn(document, "addEventListener");
  render(<PlayerActivityGuard><div>Game</div></PlayerActivityGuard>);
  await act(async () => {});
  await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  const activity = listeners.mock.calls.find(([name]) => name === "pointerdown")?.[1];
  const click = listeners.mock.calls.find(([name]) => name === "click")?.[1];
  if (typeof activity !== "function" || typeof click !== "function") throw new Error("Missing input listeners");
  await act(async () => {
    activity.call(document, { isTrusted: true, type: "pointerdown" } as Event);
    click.call(document, { isTrusted: true, type: "click" } as Event);
    click.call(document, { isTrusted: true, type: "click" } as Event);
  });
  expect(mocks.heartbeat).toHaveBeenCalledTimes(2);
  expect(mocks.heartbeat).toHaveBeenLastCalledWith({ data: { idleMs: 0 } });
});

it("refreshes online immediately even within the usual activity interval", async () => {
  vi.useFakeTimers(); vi.setSystemTime(1000000);
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  render(<PlayerActivityGuard><div>Game</div></PlayerActivityGuard>);
  await act(async () => {});
  await act(async () => { window.dispatchEvent(new Event("player-presence-refresh")); });
  expect(mocks.heartbeat).toHaveBeenCalledTimes(2);
});