import { describe, expect, it, vi } from "vitest";
import { createBatchedFetch } from "../lib/batched-fetch";
import { allowedBatchPath, decodeBatchBody, encodeBatchBody, type BatchRequest } from "../lib/request-batch";
import { parseBatch } from "../lib/batch-dispatch.server";

const origin = "https://game.example";
const backend = "https://data.example";
const auth = { authorization: "Bearer test-caller" };

function reply(operations: BatchRequest[]) {
  return new Response(operations.map(item => JSON.stringify({ id: item.id, status: 200, headers: [["content-type", "application/json"], ["content-range", "0-0/79"]], body: encodeBatchBody(new TextEncoder().encode(JSON.stringify({ path: item.path }))) }) + "\n").join(""));
}

describe("shared game transport", () => {
  it("sends ten different page reads in one phone request, retaining every result", async () => {
    const native = vi.fn<typeof fetch>(async (_input, init) => reply(JSON.parse(String(init?.body)) as BatchRequest[]));
    const fetcher = createBatchedFetch(native, origin, backend);
    const responses = await Promise.all(Array.from({ length: 10 }, (_, index) => fetcher(`${backend}/rest/v1/profiles?id=eq.${index}`, { headers: auth })));
    expect(native).toHaveBeenCalledTimes(1);
    expect(new URL(String(native.mock.calls[0]?.[0])).pathname).toBe("/api/public/game-batch");
    expect(await Promise.all(responses.map(response => response.json()))).toEqual(Array.from({ length: 10 }, (_, index) => ({ path: `/rest/v1/profiles?id=eq.${index}` })));
  });

  it("combines ranking server functions, chat reads and HEAD counts without losing the exact 79 count", async () => {
    const native = vi.fn<typeof fetch>(async (_input, init) => reply(JSON.parse(String(init?.body)) as BatchRequest[]));
    const fetcher = createBatchedFetch(native, origin, backend);
    const responses = await Promise.all([
      fetcher(`${origin}/_serverFn/ranking`, { method: "POST", headers: { ...auth, "x-tsr-serverfn": "true" }, body: "{}" }),
      fetcher(`${backend}/rest/v1/chat_messages`, { headers: auth }),
      fetcher(`${backend}/rest/v1/player_items`, { method: "HEAD", headers: auth }),
    ]);
    expect(native).toHaveBeenCalledTimes(1);
    expect(responses[2]?.headers.get("content-range")).toBe("0-0/79");
    expect(await responses[2]?.text()).toBe("");
    expect(await responses[0]?.json()).toEqual({ path: "/_serverFn/ranking" });
    expect(await responses[1]?.json()).toEqual({ path: "/rest/v1/chat_messages" });
  });

  it("isolates callers even when their reads happen together", async () => {
    const native = vi.fn<typeof fetch>(async (_input, init) => reply(JSON.parse(String(init?.body)) as BatchRequest[]));
    const fetcher = createBatchedFetch(native, origin, backend);
    await Promise.all([fetcher(`${backend}/rest/v1/profiles`, { headers: auth }), fetcher(`${backend}/rest/v1/profiles`, { headers: { authorization: "Bearer different-caller" } })]);
    expect(native).toHaveBeenCalledTimes(2);
    for (const [, init] of native.mock.calls) expect(String(init?.body)).not.toContain("Bearer");
  });

  it("releases a ready counter without waiting for a slower response in the same batch", async () => {
    let stream: ReadableStreamDefaultController<Uint8Array> | undefined;
    let operations: BatchRequest[] = [];
    const native = vi.fn<typeof fetch>(async (_input, init) => {
      operations = JSON.parse(String(init?.body)) as BatchRequest[];
      return new Response(new ReadableStream<Uint8Array>({ start(controller) { stream = controller; } }));
    });
    const fetcher = createBatchedFetch(native, origin, backend);
    const fast = fetcher(`${backend}/rest/v1/player_items`, { headers: auth });
    let slowReady = false;
    const slow = fetcher(`${backend}/rest/v1/game_avatars`, { headers: auth }).then(response => { slowReady = true; return response; });
    await vi.waitFor(() => expect(native).toHaveBeenCalledTimes(1));
    const first = operations[0];
    const second = operations[1];
    if (!first || !second || !stream) throw new Error("Missing batch operations");
    stream.enqueue(new TextEncoder().encode(JSON.stringify({ id: first.id, status: 200, headers: [], body: encodeBatchBody(new TextEncoder().encode("79")) }) + "\n"));
    expect(await (await fast).text()).toBe("79");
    expect(slowReady).toBe(false);
    stream.enqueue(new TextEncoder().encode(JSON.stringify({ id: second.id, status: 403, headers: [], body: "" }) + "\n"));
    stream.close();
    expect((await slow).status).toBe(403);
  });

  it("keeps cancellation local rather than cancelling another page read", async () => {
    const native = vi.fn<typeof fetch>(async (_input, init) => reply(JSON.parse(String(init?.body)) as BatchRequest[]));
    const fetcher = createBatchedFetch(native, origin, backend);
    const abort = new AbortController();
    const cancelled = fetcher(`${backend}/rest/v1/profiles`, { headers: auth, signal: abort.signal });
    const healthy = fetcher(`${backend}/rest/v1/player_items`, { headers: auth });
    const rejected = expect(cancelled).rejects.toThrow();
    abort.abort();
    await rejected;
    expect(await (await healthy).json()).toEqual({ path: "/rest/v1/player_items" });
    const operations = JSON.parse(String(native.mock.calls[0]?.[1]?.body)) as BatchRequest[];
    expect(operations).toHaveLength(1);
  });

  it("deduplicates expiry settlement and identical reads, but not two purchases", async () => {
    const native = vi.fn<typeof fetch>(async (_input, init) => reply(JSON.parse(String(init?.body)) as BatchRequest[]));
    const fetcher = createBatchedFetch(native, origin, backend);
    const paths = ["profiles", "profiles", "rpc/auction_settle_expired", "rpc/auction_settle_expired", "rpc/buy_item", "rpc/buy_item"];
    const responses = await Promise.all(paths.map(path => fetcher(`${backend}/rest/v1/${path}`, { headers: auth, ...(path.startsWith("rpc/") ? { method: "POST", body: "{}" } : {}) })));
    const operations = JSON.parse(String(native.mock.calls[0]?.[1]?.body)) as BatchRequest[];
    expect(operations).toHaveLength(4);
    expect(operations.filter(item => item.path.endsWith("buy_item"))).toHaveLength(2);
    expect(await responses[0]?.json()).toEqual(await responses[1]?.json());
  });

  it("never automatically replays an operation after a transport failure", async () => {
    const native = vi.fn<typeof fetch>(async () => new Response(null, { status: 502 }));
    const fetcher = createBatchedFetch(native, origin, backend);
    await expect(fetcher(`${backend}/rest/v1/rpc/buy_item`, { headers: auth, method: "POST", body: "{}" })).rejects.toThrow();
    expect(native).toHaveBeenCalledTimes(1);
  });

  it("does not delay auth, uploads, public reads, external requests or direct table writes", async () => {
    const native = vi.fn<typeof fetch>(async () => new Response("ok"));
    const fetcher = createBatchedFetch(native, origin, backend);
    await fetcher(`${backend}/auth/v1/token`, { method: "POST", headers: auth });
    await fetcher(`${backend}/storage/v1/upload`, { method: "POST", body: new FormData(), headers: auth });
    await fetcher(`${backend}/rest/v1/profiles`);
    await fetcher("https://elsewhere.example/rest/v1/profiles", { headers: auth });
    await fetcher(`${backend}/rest/v1/chat_messages`, { method: "POST", headers: auth, body: "{}" });
    expect(native).toHaveBeenCalledTimes(5);
    expect(native.mock.calls.some(([input]) => String(input).includes("game-batch"))).toBe(false);
  });

  it("uses the configured preview data prefix rather than another database", async () => {
    const native = vi.fn<typeof fetch>(async (_input, init) => reply(JSON.parse(String(init?.body)) as BatchRequest[]));
    const fetcher = createBatchedFetch(native, origin, origin + "/cloud-proxy");
    const response = await fetcher(`${origin}/cloud-proxy/rest/v1/profiles`, { headers: auth });
    expect(await response.json()).toEqual({ path: "/rest/v1/profiles" });
  });

  it("preserves binary framed responses and Azerbaijani text", () => {
    const bytes = new TextEncoder().encode("Əşya çantası: 79 — döyüşçü\u0000\u0001");
    expect(Array.from(decodeBatchBody(encodeBatchBody(bytes)))).toEqual(Array.from(bytes));
  });

  it("rejects arbitrary destinations, duplicate identifiers and non-RPC data writes", () => {
    const operation: BatchRequest = { id: 0, kind: "data", path: "/rest/v1/profiles", method: "GET", headers: {} };
    expect(parseBatch([operation])).toEqual([operation]);
    for (const path of ["https://elsewhere.example", "/rest/v1/../auth", "/rest/v1/profiles#fragment", "/rest/v1/profiles\\test"]) expect(allowedBatchPath("data", path)).toBe(false);
    expect(() => parseBatch([operation, operation])).toThrow();
    expect(() => parseBatch([{ ...operation, method: "POST", body: "{}" }])).toThrow();
    expect(() => parseBatch([{ ...operation, kind: "function", path: "/api/public/game-batch" }])).toThrow();
  });
});