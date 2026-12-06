import { describe, expect, it } from "vitest";
import { freshDocument } from "@/lib/document-cache";

describe("fresh documents", () => {
  it("forbids browser and CDN HTML storage without changing its content or status", async () => {
    const response = freshDocument(new Response("page", { status: 200, headers: { "content-type": "text/html; charset=utf-8", "x-test": "retained" } }));
    expect(response.headers.get("cache-control")).toBe("no-store, no-cache, must-revalidate, max-age=0");
    expect(response.headers.get("cdn-cache-control")).toBe("no-store");
    expect(response.headers.get("cloudflare-cdn-cache-control")).toBe("no-store");
    expect(response.headers.get("x-test")).toBe("retained");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("page");
  });
  it("does not disable caching for scripts, images or API responses", () => {
    for (const type of ["application/javascript", "image/png", "application/json"]) {
      const response = new Response("asset", { headers: { "content-type": type, "cache-control": "public, max-age=31536000, immutable" } });
      expect(freshDocument(response)).toBe(response);
      expect(response.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    }
  });
});