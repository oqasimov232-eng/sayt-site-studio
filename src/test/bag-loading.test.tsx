import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

const search = vi.hoisted((): { view?: "items" | "potions" } => ({}));
const mocks = vi.hoisted(() => ({ read: vi.fn((): Promise<unknown> => new Promise<never>(() => {})) }));
vi.mock("@/lib/game-data", () => ({ gameHead: vi.fn(), profileQuery: (id: string) => ({ queryKey: ["profile", id], queryFn: async () => ({ id }) }) }));
vi.mock("@/lib/items-data", async importOriginal => ({ ...await importOriginal<object>(), ownedItemsQuery: (id: string) => ({ queryKey: ["owned", id], queryFn: mocks.read }), bagItemsQuery: (id: string) => ({ queryKey: ["owned", id, "bag"], queryFn: mocks.read }) }));
vi.mock("@/lib/consumables-data", () => ({ ownedConsumablesQuery: (id: string) => ({ queryKey: ["consumables-owned", id], queryFn: mocks.read }), potionEffectsQuery: (id: string) => ({ queryKey: ["potion-effects", id], queryFn: mocks.read }) }));
vi.mock("@/lib/bag-upgrades-data", () => ({ bagUpgradeQuery: (id: string) => ({ queryKey: ["bag-upgrade", id], queryFn: mocks.read }), useBagUpgrade: () => ({ capacity: 24 }) }));
vi.mock("@/lib/menu-counts", () => ({
  bagItemCountQuery: (id: string) => ({ queryKey: ["owned", id, "count"], queryFn: mocks.read }),
  bagStoneCountQuery: (id: string) => ({ queryKey: ["consumables-owned", id, "stones-count"], queryFn: mocks.read }),
  bagPotionCountQuery: (id: string) => ({ queryKey: ["consumables-owned", id, "potions-count"], queryFn: mocks.read }),
}));
vi.mock("@/components/game-shell", () => ({ GameShell: ({ children }: { children: ReactNode }) => <main>{children}</main>, GameRow: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useRouteContext: () => ({ user: { id: "player" } }), useSearch: () => search }),
  useNavigate: () => vi.fn(),
  Link: ({ to, search, children, className }: { to: string; search?: { view?: string }; children: ReactNode; className?: string }) => <a className={className} href={`${to}${search?.view ? `?view=${search.view}` : ""}`}>{children}</a>,
}));
import { loadBagPage } from "../lib/bag-loading";
import { Route } from "../routes/_authenticated/bag";

afterEach(() => { cleanup(); delete search.view; mocks.read.mockReset(); mocks.read.mockImplementation(() => new Promise<never>(() => {})); });

describe("non-blocking bag entry", () => {
  it("opens the menu while settlement/counts are pending, without requesting image lists", async () => {
    const cache = new QueryClient();
    await loadBagPage(cache, "player");
    expect(cache.getQueryData(["profile", "player"])).toEqual({ id: "player" });
    expect(cache.getQueryState(["owned", "player"])).toBeUndefined();
    expect(cache.getQueryState(["consumables-owned", "player"])).toBeUndefined();
    expect(cache.getQueryState(["potion-effects", "player"])).toBeUndefined();
    expect(cache.getQueryState(["owned", "player", "count"])?.fetchStatus).toBe("fetching");
    cache.clear();
  });
  it("does not block direct item entry on unfinished inventory or potion requests", async () => {
    const cache = new QueryClient();
    await loadBagPage(cache, "player", "items");
    expect(cache.getQueryState(["owned", "player", "bag"])?.fetchStatus).toBe("fetching");
    expect(cache.getQueryState(["owned", "player"])).toBeUndefined();
    expect(cache.getQueryState(["consumables-owned", "player"])?.fetchStatus).toBe("fetching");
    expect(cache.getQueryState(["owned", "player", "count"])).toBeUndefined();
    expect(cache.getQueryState(["potion-effects", "player"])).toBeUndefined();
    cache.clear();
  });
  it("opens potions without requesting the item list", async () => {
    const cache = new QueryClient();
    await loadBagPage(cache, "player", "potions");
    expect(cache.getQueryState(["owned", "player", "bag"])).toBeUndefined();
    expect(cache.getQueryState(["owned", "player"])).toBeUndefined();
    expect(cache.getQueryState(["consumables-owned", "player"])?.fetchStatus).toBe("fetching");
    cache.clear();
  });
  it("offers a retry inside the bag when a list read fails", async () => {
    mocks.read.mockRejectedValue(new Error("List request failed"));
    search.view = "items";
    const cache = new QueryClient({ defaultOptions: { queries: { retry: false, throwOnError: true } } });
    const Bag = Route.options.component!;
    render(<QueryClientProvider client={cache}><Bag /></QueryClientProvider>);
    expect(await screen.findByRole("button", { name: "Yenidən aç" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Menim döyüşçüm" })).toBeVisible();
    cache.clear();
  });
  it("keeps category and return links usable while every count is still pending", () => {
    const cache = new QueryClient();
    const Bag = Route.options.component!;
    const mounted = render(<QueryClientProvider client={cache}><Bag /></QueryClientProvider>);
    expect(screen.getByRole("link", { name: "Eşyalar" })).toHaveAttribute("href", "/bag?view=items");
    expect(screen.getByRole("link", { name: "Mecunlar" })).toHaveAttribute("href", "/bag?view=potions");
    expect(screen.getByRole("link", { name: "Menim döyüşçüm" })).toHaveAttribute("href", "/warrior");
    mounted.unmount();
    cache.clear();
  });
  it("keeps bag navigation available when counts fail instead of throwing out the page", async () => {
    mocks.read.mockRejectedValue(new Error("Count request failed"));
    const cache = new QueryClient({ defaultOptions: { queries: { retry: false, throwOnError: true } } });
    const Bag = Route.options.component!;
    render(<QueryClientProvider client={cache}><Bag /></QueryClientProvider>);
    expect(await screen.findByRole("button", { name: "Sayı yenilə" })).toBeVisible();
    expect(await screen.findByRole("button", { name: "Məcun sayını yenilə" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Eşyalar" })).toHaveAttribute("href", "/bag?view=items");
    expect(screen.getByRole("link", { name: "Menim döyüşçüm" })).toBeVisible();
    mocks.read.mockResolvedValue(3);
    fireEvent.click(screen.getByRole("button", { name: "Məcun sayını yenilə" }));
    expect(await screen.findByText("(3)")).toBeVisible();
    cache.clear();
  });
});