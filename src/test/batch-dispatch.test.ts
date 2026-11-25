import { beforeEach, describe, expect, it, vi } from "vitest";
import { dispatchBatch } from "../lib/batch-dispatch.server";
import { decodeBatchBody } from "../lib/request-batch";

const mocks = vi.hoisted(() => ({ claims: vi.fn(), entry: vi.fn(), client: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.client }));
vi.mock("@tanstack/react-start/server-entry", () => ({ default: { fetch: mocks.entry } }));
const token = "Bearer synthetic.caller.signature";
const origin = "https://game.example";
const operation = { id: 0, kind: "function", path: "/_serverFn/readWarrior", method: "POST", headers: { "content-type": "application/json" }, body: "{}" };

function request(input: unknown, headers: Record<string, string> = {}) {
  return new Request(origin + "/api/public/game-batch", { method: "POST", headers: { origin, authorization: token, ...headers }, body: JSON.stringify(input) });
}

beforeEach(() => {
  vi.restoreAllMocks();
  mocks.claims.mockReset().mockResolvedValue({ data: { claims: { sub: "caller-id" } }, error: null });
  mocks.entry.mockReset().mockResolvedValue(new Response("confirmed", { status: 200 }));
  mocks.client.mockReset().mockReturnValue({ auth: { getClaims: mocks.claims } });
  vi.stubEnv("SUPABASE_URL", "https://runtime-data.example");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
});

describe("authenticated local batch dispatch", () => {
  it("rejects cross-origin and missing caller authorization before executing anything", async () => {
    expect((await dispatchBatch(request([operation], { origin: "https://elsewhere.example" }))).status).toBe(403);
    expect((await dispatchBatch(request([operation], { authorization: "" }))).status).toBe(401);
    expect(mocks.claims).not.toHaveBeenCalled();
    expect(mocks.entry).not.toHaveBeenCalled();
  });

  it("rejects invalid sessions without exposing data", async () => {
    mocks.claims.mockResolvedValue({ data: null, error: new Error("invalid") });
    expect((await dispatchBatch(request([operation]))).status).toBe(401);
    expect(mocks.entry).not.toHaveBeenCalled();
  });

  it("dispatches functions locally with original caller authorization and trusted origin", async () => {
    const response = await dispatchBatch(request([operation], { cookie: "app-session=synthetic", "cf-connecting-ip": "192.0.2.1", "user-agent": "Mozilla/5.0 (Linux; Android 13; SM-A525F Build/TP1) Chrome/130.0" }));
    const line = JSON.parse((await response.text()).trim()) as { status: number; body: string };
    const child = mocks.entry.mock.calls[0]?.[0] as Request | undefined;
    expect(child?.url).toBe(origin + "/_serverFn/readWarrior");
    expect(child?.headers.get("authorization")).toBe(token);
    expect(child?.headers.get("origin")).toBe(origin);
    expect(child?.headers.get("cf-connecting-ip")).toBe("192.0.2.1");
    expect(child?.headers.get("user-agent")).toBe("Mozilla/5.0 (Linux; Android 13; SM-A525F Build/TP1) Chrome/130.0");
    expect(child?.headers.get("x-tsr-serverfn")).toBe("true");
    expect(line.status).toBe(200);
    expect(new TextDecoder().decode(decodeBatchBody(line.body))).toBe("confirmed");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("forwards data using only runtime URL, caller bearer and publishable key, never cookies or privileged keys", async () => {
    const downstream = vi.fn<typeof fetch>(async () => new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", downstream);
    try {
      const response = await dispatchBatch(request([{ ...operation, kind: "data", method: "GET", body: undefined, path: "/rest/v1/player_items", headers: { authorization: "Bearer forged", apikey: "forged", cookie: "forged", "x-forwarded-for": "forged" } }]));
      await response.text();
      const child = downstream.mock.calls[0]?.[0] as Request | undefined;
      expect(child?.url).toBe("https://runtime-data.example/rest/v1/player_items");
      expect(child?.headers.get("authorization")).toBe(token);
      expect(child?.headers.get("apikey")).toBe("sb_publishable_test");
      expect(child?.headers.get("cookie")).toBeNull();
      expect(child?.headers.get("x-forwarded-for")).toBeNull();
      expect(mocks.entry).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });

  it("rejects batch recursion and arbitrary URLs", async () => {
    expect((await dispatchBatch(request([{ ...operation, path: "/api/public/game-batch" }]))).status).toBe(400);
    expect((await dispatchBatch(request([{ ...operation, path: "https://elsewhere.example" }]))).status).toBe(400);
    expect(mocks.entry).not.toHaveBeenCalled();
  });
});