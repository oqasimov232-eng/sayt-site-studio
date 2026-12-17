import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { PageQueryClient } from "@/lib/page-query-client";

const mocks = vi.hoisted(() => ({ read: vi.fn(), subscribe: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/game-data", () => ({
  onlineQuery: { queryKey: ["online"], queryFn: mocks.read },
  profileQuery: (id: string) => ({ queryKey: ["profile", id], queryFn: async () => ({ id }) }),
  gameHead: vi.fn(),
}));
vi.mock("@/lib/online-presence", () => ({ subscribeOnlinePresence: mocks.subscribe }));
vi.mock("@/lib/player-activity", () => ({ requestOnlinePresenceRefresh: mocks.refresh }));
vi.mock("@/components/player-name", () => ({ PlayerName: ({ player }: { player: { login: string } }) => <>{player.login}</> }));
vi.mock("@/components/game-shell", () => ({ GameShell: ({ children }: { children: ReactNode }) => <main>{children}</main>, GameRow: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useRouteContext: () => ({ user: { id: "one" } }) }),
  Link: ({ children, to, className }: { children: ReactNode; to: string; className?: string }) => <a href={to} className={className}>{children}</a>,
}));
import { Route } from "@/routes/_authenticated/online";

const players = [
  { user_id: "one", last_seen: "2026-12-17T07:00:02Z", profiles: { login: "Bir", side: "insan" } },
  { user_id: "two", last_seen: "2026-12-17T07:00:01Z", profiles: { login: "İki", side: "insan" } },
];
const changed = [players[0], { ...players[1], last_seen: "2026-12-17T07:00:03Z" }];
const names = () => screen.getAllByRole("link").filter(link => link.classList.contains("game-player-name")).map(link => link.textContent);
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("keeps the visible order on activity, focus and reconnect, then refreshes on the top link", async () => {
  const cache = new PageQueryClient();
  cache.setQueryData(["online"], players);
  mocks.read.mockResolvedValue(changed);
  const Online = Route.options.component!;
  render(<QueryClientProvider client={cache}><Online /></QueryClientProvider>);
  expect(names()).toEqual(["Bir", "İki"]);
  expect(mocks.refresh).toHaveBeenCalledTimes(1);
  expect(mocks.subscribe).not.toHaveBeenCalled();
  await cache.invalidateQueries({ queryKey: ["online"], refetchType: "none" });
  fireEvent(window, new Event("focus"));
  fireEvent(window, new Event("online"));
  expect(names()).toEqual(["Bir", "İki"]);
  expect(mocks.read).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("link", { name: "Hal-hazırda Online (2)" }));
  await waitFor(() => expect(names()).toEqual(["İki", "Bir"]));
  expect(mocks.read).toHaveBeenCalledTimes(1);
  cache.clear();
});

it("reads the latest activity again when entering the page", async () => {
  const cache = new PageQueryClient();
  cache.setQueryData(["online"], players);
  mocks.read.mockResolvedValue(changed);
  const loader = Route.options.loader;
  if (typeof loader !== "function") throw new Error("Online loader missing");
  await loader({ context: { queryClient: cache, user: { id: "one" } } } as Parameters<typeof loader>[0]);
  expect(cache.getQueryData(["online"])).toEqual(changed);
  expect(mocks.read).toHaveBeenCalledTimes(1);
  cache.clear();
});