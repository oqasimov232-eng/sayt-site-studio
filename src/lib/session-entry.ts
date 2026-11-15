type EntrySession = { expires_at?: number | undefined };
type AuthError = { name?: string | undefined; status?: number | undefined };
type SessionResponse<T> = { data: { session: T | null }; error: AuthError | null };
type EntryAuth<T> = {
  getSession: () => Promise<SessionResponse<T>>;
  refreshSession: () => Promise<SessionResponse<T>>;
};

export type EntryResult = "ready" | "signed-out" | "retry";

function retryable(error: AuthError) {
  return error.name === "AuthRetryableFetchError" || error.name === "TypeError" ||
    error.status === undefined || error.status === 0 || error.status === 429 || error.status >= 500;
}

// Do not turn a temporary connection failure into a request for the password.
export async function resolveSessionEntry<T extends EntrySession>(auth: EntryAuth<T>, now = Date.now()): Promise<EntryResult> {
  try {
    const current = await auth.getSession();
    const session = current.data.session;
    if (session && (session.expires_at === undefined || session.expires_at * 1000 > now + 120000)) return "ready";
    const restored = await auth.refreshSession();
    if (restored.data.session) return "ready";
    if (restored.error && retryable(restored.error)) return "retry";
    if (current.error && retryable(current.error) && !restored.error) return "retry";
    return "signed-out";
  } catch {
    return "retry";
  }
}