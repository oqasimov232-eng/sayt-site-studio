// Transport only: every operation retains its own authorization, result and error.
export const BATCH_PATH = "/api/public/game-batch";
export const BATCH_LIMIT = 64;
export const BATCH_BODY_LIMIT = 64_000;

export type BatchRequest = {
  id: number;
  kind: "function" | "data";
  path: string;
  method: "GET" | "HEAD" | "POST";
  headers: Record<string, string>;
  body?: string;
};
export type BatchResult = {
  id: number;
  status: number;
  headers: [string, string][];
  body: string;
};

export function allowedBatchPath(kind: BatchRequest["kind"], path: string) {
  // Fixed destinations only: no arbitrary URLs, traversal or internal endpoints.
  if (path.length > 64_000 || path.includes("\\") || path.includes("#")) return false;
  return kind === "function"
    ? /^\/_serverFn\/[A-Za-z0-9_-]+(?:\?[^#]*)?$/.test(path)
    : /^\/rest\/v1\/(?:rpc\/)?[A-Za-z_][A-Za-z0-9_]*(?:\?[^#]*)?$/.test(path);
}

export function encodeBatchBody(bytes: Uint8Array) {
  let text = "";
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    text += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(text);
}

export function decodeBatchBody(body: string) {
  return Uint8Array.from(atob(body), character => character.charCodeAt(0));
}