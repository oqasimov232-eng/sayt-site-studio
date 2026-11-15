import { describe, expect, it } from "vitest";
import { sessionTransitions } from "../lib/session-transitions";

describe("remembered account transitions", () => {
  it("keeps cached navigation when the same account returns after fifteen minutes", () => {
    const transition = sessionTransitions();
    expect(transition("INITIAL_SESSION", "admin")).toBe("none");
    expect(transition("SIGNED_IN", "admin")).toBe("none");
    expect(transition("TOKEN_REFRESHED", "admin")).toBe("none");
  });
  it("invalidates navigation for a genuine sign-in and sign-out", () => {
    const transition = sessionTransitions();
    transition("INITIAL_SESSION", null);
    expect(transition("SIGNED_IN", "player")).toBe("signed-in");
    expect(transition("SIGNED_OUT", null)).toBe("signed-out");
  });
  it("refreshes profile without resetting navigation on profile updates", () => {
    const transition = sessionTransitions();
    transition("INITIAL_SESSION", "player");
    expect(transition("USER_UPDATED", "player")).toBe("profile");
  });
});