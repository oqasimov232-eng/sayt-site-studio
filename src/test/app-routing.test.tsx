import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it.each([
    ["/auction", "/_authenticated/auction"],
    ["/auction/123", "/_authenticated/auction_/$id"],
    ["/auction-sell", "/_authenticated/auction-sell"],
  ])("matches %s without nesting lot pages inside the auction list", (path, routeId) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const matches = router.matchRoutes(path);
    expect(matches.some(match => match.routeId === "/_authenticated")).toBe(true);
    expect(matches.at(-1)?.routeId).toBe(routeId);
    if (path === "/auction/123") {
      expect(matches.some(match => match.routeId === "/_authenticated/auction")).toBe(false);
      expect(matches.at(-1)?.params).toMatchObject({ id: "123" });
    }
  });
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });
  it.each(["/game", "/warrior", "/chat", "/online", "/bag", "/search", "/forum", "/settings", "/help", "/information", "/contact", "/brilliant", "/smileys", "/admin-smileys", "/energy", "/gifts", "/avatars", "/admin-gifts", "/admin-avatars"])("keeps %s under the sign-in gate", (path) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const matches = router.matchRoutes(path);
    expect(matches.some(match => match.routeId === "/_authenticated")).toBe(true);
    expect(matches.at(-1)?.routeId).toBe(`/_authenticated${path}`);
  });
  it.each(["wins", "rank", "gold", "mobs", "active", "brilliant"])("opens the protected %s leaderboard as a separate page", (kind) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const matches = router.matchRoutes(`/ranking/${kind}`);
    expect(matches.some(match => match.routeId === "/_authenticated")).toBe(true);
    expect(matches.at(-1)?.routeId).toBe("/_authenticated/ranking_/$kind");
    expect(matches.some(match => match.routeId === "/_authenticated/ranking")).toBe(false);
  });
});
