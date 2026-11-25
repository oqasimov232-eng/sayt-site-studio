import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { allowedBatchPath, BATCH_BODY_LIMIT, BATCH_LIMIT, encodeBatchBody, type BatchRequest } from "./request-batch";

const operation = z.object({
  id: z.number().int().nonnegative(),
  kind: z.enum(["function", "data"]),
  path: z.string().max(64_000),
  method: z.enum(["GET", "HEAD", "POST"]),
  headers: z.record(z.string(), z.string().max(8192)),
  body: z.string().max(BATCH_BODY_LIMIT).optional(),
}).strict();

const forwardedHeaders = new Set(["accept", "content-type", "prefer", "range", "range-unit", "accept-profile", "content-profile", "x-tsr-serverfn"]);

export function parseBatch(input: unknown): BatchRequest[] {
  const operations = z.array(operation).min(1).max(BATCH_LIMIT).parse(input);
  const ids = new Set<number>();
  for (const item of operations) {
    if (!allowedBatchPath(item.kind, item.path) || ids.has(item.id)
      || (item.method !== "POST" && item.body !== undefined)
      || (item.kind === "function" && item.method === "HEAD")
      || (item.kind === "data" && item.method === "POST" && !item.path.startsWith("/rest/v1/rpc/"))) throw new Error("Sorğu yanlışdır.");
    ids.add(item.id);
  }
  return operations.map(({ body, ...item }) => ({ ...item, ...(body === undefined ? {} : { body }) }));
}

export async function dispatchBatch(request: Request) {
  const origin = new URL(request.url).origin;
  if (request.headers.get("origin") !== origin || request.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403 });
  const token = request.headers.get("authorization");
  if (!token?.startsWith("Bearer ") || token.slice(7).split(".").length !== 3) return new Response(null, { status: 401 });
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return new Response(null, { status: 503 });
  // Verify the caller; only their bearer + publishable key ever reach PostgREST.
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.getClaims(token.slice(7));
  if (error || !data?.claims.sub) return new Response(null, { status: 401 });
  let operations: BatchRequest[];
  try {
    const text = await request.text();
    if (text.length > BATCH_LIMIT * (BATCH_BODY_LIMIT + 80_000)) return new Response(null, { status: 413 });
    operations = parseBatch(JSON.parse(text));
  } catch { return new Response(null, { status: 400 }); }
  const { default: entry } = await import("@tanstack/react-start/server-entry");
  const encoder = new TextEncoder();
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      void Promise.all(operations.map(async item => {
        const headers = new Headers();
        for (const [name, value] of Object.entries(item.headers)) if (forwardedHeaders.has(name.toLowerCase())) headers.set(name, value);
        headers.set("authorization", token);
        const target = item.kind === "data" ? url.replace(/\/$/, "") + item.path : origin + item.path;
        if (item.kind === "data") headers.set("apikey", key);
        else {
          headers.set("x-tsr-serverfn", "true");
          headers.set("origin", origin);
          headers.set("sec-fetch-site", "same-origin");
          // Trusted IP/cookies/device header remain scoped to this app and the original caller.
          for (const name of ["cookie", "cf-connecting-ip", "x-forwarded-for", "user-agent"]) {
            const value = request.headers.get(name);
            if (value) headers.set(name, value);
          }
        }
        try {
          const child = new Request(target, { method: item.method, headers, ...(item.body === undefined ? {} : { body: item.body }) });
          // Local dispatch runs the normal function middleware without a network hairpin.
          const result = item.kind === "function" ? await entry.fetch(child) : await fetch(child);
          const body = encodeBatchBody(new Uint8Array(await result.arrayBuffer()));
          if (!cancelled) controller.enqueue(encoder.encode(JSON.stringify({ id: item.id, status: result.status, headers: Array.from(result.headers).filter(([name]) => !["set-cookie", "content-length", "content-encoding"].includes(name)), body }) + "\n"));
        } catch {
          if (!cancelled) controller.enqueue(encoder.encode(JSON.stringify({ id: item.id, status: 502, headers: [], body: encodeBatchBody(encoder.encode("Məlumat alınmadı. Yenidən cəhd edin.")) }) + "\n"));
        }
      })).then(() => { if (!cancelled) controller.close(); }).catch(error => { if (!cancelled) controller.error(error); });
    },
    cancel() { cancelled = true; },
  });
  // Independent responses stream as soon as ready; heavy images never hold up counters.
  return new Response(stream, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
}