import { describe, expect, it, vi } from "vitest";
import { resolveSessionEntry } from "../lib/session-entry";

const now = 1800000000000;
const response = (session: { expires_at?: number } | null, error: { name?: string; status?: number } | null = null) => ({ data: { session }, error });
const auth = (current: ReturnType<typeof response>, restored = response(null)) => ({
  getSession: vi.fn().mockResolvedValue(current), refreshSession: vi.fn().mockResolvedValue(restored),
});

describe("home-page remembered entry", () => {
  it("returns an existing valid account without a refresh request", async () => {
    const client = auth(response({ expires_at: now / 1000 + 3600 }));
    expect(await resolveSessionEntry(client, now)).toBe("ready");
    expect(client.refreshSession).not.toHaveBeenCalled();
  });
  it("restores a five-hour-old access token before allowing entry", async () => {
    const client = auth(response({ expires_at: now / 1000 - 18000 }), response({ expires_at: now / 1000 + 3600 }));
    expect(await resolveSessionEntry(client, now)).toBe("ready");
    expect(client.refreshSession).toHaveBeenCalledOnce();
  });
  it("attempts silent recovery when the initial session is absent", async () => {
    expect(await resolveSessionEntry(auth(response(null), response({ expires_at: now / 1000 + 3600 })), now)).toBe("ready");
  });
  it("does not show login after a temporary connection failure", async () => {
    expect(await resolveSessionEntry(auth(response(null), response(null, { name: "AuthRetryableFetchError", status: 503 })), now)).toBe("retry");
  });
  it("does not show login after a thrown network error", async () => {
    const client = auth(response(null));
    client.getSession.mockRejectedValue(new TypeError("offline"));
    expect(await resolveSessionEntry(client, now)).toBe("retry");
  });
  it("allows login when the player has signed out or has no saved account", async () => {
    expect(await resolveSessionEntry(auth(response(null), response(null, { name: "AuthSessionMissingError", status: 400 })), now)).toBe("signed-out");
  });
  it("allows login when the saved refresh token has genuinely been revoked", async () => {
    expect(await resolveSessionEntry(auth(response(null), response(null, { name: "AuthApiError", status: 400 })), now)).toBe("signed-out");
  });
});