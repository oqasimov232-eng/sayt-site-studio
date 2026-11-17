import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { isSitemapRouteIncluded, sitemapStaticPaths, sitemapXML } from "../lib/sitemap";

function inventory() {
  const root = createRootRoute({ staticData: { sitemap: false } });
  const home = createRoute({ getParentRoute: () => root, path: "/", staticData: { sitemap: true } });
  const auth = createRoute({ getParentRoute: () => root, path: "auth", staticData: { sitemap: true } });
  const alias = createRoute({ getParentRoute: () => root, path: "index", staticData: { sitemap: false } });
  const privateRoot = createRoute({ getParentRoute: () => root, id: "_authenticated", staticData: { sitemap: "exclude-subtree" } });
  const warrior = createRoute({ getParentRoute: () => privateRoot, path: "warrior", staticData: { sitemap: true } });
  const item = createRoute({ getParentRoute: () => privateRoot, path: "item/$id", staticData: { sitemap: false } });
  const router = createRouter({ routeTree: root.addChildren([home, auth, alias, privateRoot.addChildren([warrior, item])]) });
  return { router, warrior };
}

describe("public sitemap", () => {
  it("includes homepage and registration, not aliases or protected game pages", () => {
    expect(sitemapStaticPaths(inventory().router)).toEqual(["/", "/auth"]);
  });
  it("cannot override a protected ancestor with an included child", () => {
    expect(isSitemapRouteIncluded(inventory().warrior)).toBe(false);
  });
  it("uses the real public domain and omits invented modification dates", () => {
    const xml = sitemapXML("https://clan.az", [{ path: "/" }, { path: "/auth" }]);
    expect(xml).toContain("<loc>https://clan.az/</loc>");
    expect(xml).toContain("<loc>https://clan.az/auth</loc>");
    expect(xml).not.toContain("lastmod");
  });
  it("deduplicates URLs and rejects external or traversal destinations", () => {
    expect(sitemapXML("https://clan.az", [{ path: "/auth" }, { path: "/auth" }]).match(/<url>/g)).toHaveLength(1);
    for (const path of ["//example.com", "/../secret", "/auth?mode=register", "/bad\\path"]) {
      expect(() => sitemapXML("https://clan.az", [{ path }])).toThrow();
    }
  });
});