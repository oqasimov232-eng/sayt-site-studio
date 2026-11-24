import { allowedBatchPath, BATCH_BODY_LIMIT, BATCH_LIMIT, BATCH_PATH, decodeBatchBody, type BatchRequest, type BatchResult } from "./request-batch";

type Pending = {
  request: BatchRequest;
  resolve: (response: Response) => void;
  reject: (error: unknown) => void;
  signal: AbortSignal | null;
  detach: () => void;
};

export function createBatchedFetch(nativeFetch: typeof fetch, origin: string, dataBase: string): typeof fetch {
  const base = new URL(dataBase, origin);
  const queues = new Map<string, Pending[]>();
  const inFlight = new Map<string, Promise<Response>>();
  let serial = 0;

  async function send(token: string, pending: Pending[]) {
    const active = pending.filter(item => !item.signal?.aborted);
    if (!active.length) return;
    const outstanding = new Map(active.map(item => [item.request.id, item]));
    try {
      const response = await nativeFetch(new URL(BATCH_PATH, origin), {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json", authorization: token },
        body: JSON.stringify(active.map(item => item.request)),
      });
      if (!response.ok || !response.body) throw new Error("Məlumat alınmadı. Yenidən cəhd edin.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        let newline = buffer.indexOf("\n");
        while (newline !== -1) {
          const line = buffer.slice(0, newline);
          buffer = buffer.slice(newline + 1);
          if (line) {
            const result = JSON.parse(line) as BatchResult;
            const item = outstanding.get(result.id);
            if (item) {
              const body = item.request.method === "HEAD" || [204, 205, 304].includes(result.status) ? null : decodeBatchBody(result.body);
              item.resolve(new Response(body, { status: result.status, headers: result.headers }));
              item.detach();
              outstanding.delete(result.id);
            }
          }
          newline = buffer.indexOf("\n");
        }
        if (done) break;
      }
      if (outstanding.size) throw new Error("Məlumat tam alınmadı. Yenidən cəhd edin.");
    } catch (error) {
      // Never replay a batch: a purchase/hit may already have committed.
      for (const item of outstanding.values()) { item.detach(); item.reject(error); }
    }
  }

  return (input, init) => {
    const source = input instanceof Request ? input : null;
    const url = new URL(source?.url ?? String(input), origin);
    const headers = new Headers(source?.headers);
    new Headers(init?.headers).forEach((value, key) => headers.set(key, value));
    const method = (init?.method ?? source?.method ?? "GET").toUpperCase();
    const token = headers.get("authorization");
    const functionCall = url.origin === origin && url.pathname.startsWith("/_serverFn/") && headers.get("x-tsr-serverfn") === "true";
    const dataCall = url.origin === base.origin && url.pathname.startsWith(base.pathname.replace(/\/$/, "") + "/rest/v1/");
    const body = init?.body;
    // Login, token refresh, uploads, external URLs and table writes stay untouched.
    if (!token?.startsWith("Bearer ") || (!functionCall && !dataCall) || !["GET", "HEAD", "POST"].includes(method)
      || (source && method === "POST") || (body != null && typeof body !== "string")
      || (typeof body === "string" && body.length > BATCH_BODY_LIMIT)
      || (dataCall && method === "POST" && !url.pathname.includes("/rest/v1/rpc/"))) return nativeFetch(input, init);
    const path = (dataCall ? url.pathname.slice(base.pathname.replace(/\/$/, "").length) : url.pathname) + url.search;
    const kind = functionCall ? "function" : "data";
    if (!allowedBatchPath(kind, path)) return nativeFetch(input, init);
    const signal = init?.signal ?? source?.signal ?? null;
    if (signal?.aborted) return Promise.reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
    // Identical reads and the idempotent expiry settlement share work, never purchases/hits.
    const share = !signal && (method === "GET" || method === "HEAD" || (kind === "data" && path === "/rest/v1/rpc/auction_settle_expired"));
    const key = JSON.stringify([token, kind, path, method, Object.fromEntries(headers), body]);
    const existing = share ? inFlight.get(key) : undefined;
    if (existing) return existing.then(response => response.clone());
    const result = new Promise<Response>((resolve, reject) => {
      const request: BatchRequest = { id: serial++, kind, path, method: method as BatchRequest["method"], headers: Object.fromEntries(headers), ...(typeof body === "string" ? { body } : {}) };
      // The token belongs to the outer request, never individual serialized operations.
      delete request.headers["authorization"];
      delete request.headers["apikey"];
      const abort = () => reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
      signal?.addEventListener("abort", abort, { once: true });
      const item: Pending = { request, resolve, reject, signal, detach: () => signal?.removeEventListener("abort", abort) };
      const queue = queues.get(token);
      if (queue) queue.push(item);
      else {
        queues.set(token, [item]);
        // One event-loop turn, not a debounce or a game-wide interaction lock.
        setTimeout(() => {
          const entries = queues.get(token) ?? [];
          queues.delete(token);
          for (let offset = 0; offset < entries.length; offset += BATCH_LIMIT) void send(token, entries.slice(offset, offset + BATCH_LIMIT));
        }, 0);
      }
    });
    if (share) {
      inFlight.set(key, result);
      void result.then(() => inFlight.delete(key), () => inFlight.delete(key));
    }
    return result.then(response => response.clone());
  };
}

let installed = false;
export function installBatchedFetch() {
  if (installed || typeof window === "undefined") return;
  const dataBase = import.meta.env["VITE_SUPABASE_URL"];
  if (!dataBase) return;
  installed = true;
  // Generated auth/client files are untouched; all game queries use the same transport.
  globalThis.fetch = createBatchedFetch(globalThis.fetch.bind(globalThis), window.location.origin, dataBase);
}