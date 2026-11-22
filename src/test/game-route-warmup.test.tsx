import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
const router = vi.hoisted(() => ({
  matchRoutes: vi.fn((path: string) => [{ routeId: path }]),
  routesById: Object.fromEntries(["/game", "/bag", "/warrior", "/castles", "/mobs", "/chat"].map(path => [path, { id: path }])),
  loadRouteChunk: vi.fn(async (_route: { id: string }) => {}),
  preloadRoute: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ useRouter: () => router }));
import { GameRouteWarmup } from "../components/game-route-warmup";

afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); });
describe("game code warmup", () => {
  it("loads six chunks sequentially without invoking route loaders", async () => {
    vi.useFakeTimers();
    render(<GameRouteWarmup enabled />);
    await act(async () => { await vi.advanceTimersByTimeAsync(3300); });
    expect(router.loadRouteChunk.mock.calls.map(call => call[0])).toEqual(
      ["/game", "/bag", "/warrior", "/castles", "/mobs", "/chat"].map(id => ({ id })),
    );
    expect(router.preloadRoute).not.toHaveBeenCalled();
  });
  it("prepares a touched link before navigation without cancelling the touch", async () => {
    const { getByRole } = render(<><GameRouteWarmup enabled /><a href="/bag">Çanta</a></>);
    const event = new Event("pointerdown", { bubbles: true, cancelable: true });
    await act(async () => { getByRole("link").dispatchEvent(event); });
    expect(router.loadRouteChunk).toHaveBeenCalledWith({ id: "/bag" });
    expect(event.defaultPrevented).toBe(false);
    expect(router.preloadRoute).not.toHaveBeenCalled();
  });
  it("does not prepare locked battle or Dragon screens", async () => {
    vi.useFakeTimers();
    render(<GameRouteWarmup enabled={false} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(router.loadRouteChunk).not.toHaveBeenCalled();
  });
});