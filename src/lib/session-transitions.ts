import type { AuthChangeEvent } from "@supabase/supabase-js";

// Auth emits SIGNED_IN again on tab focus; only identity changes reset navigation.
export function sessionTransitions() {
  let identity: string | null | undefined;
  return (event: AuthChangeEvent, next: string | null) => {
    if (event === "INITIAL_SESSION") { identity = next; return "none"; }
    if (event === "TOKEN_REFRESHED" || event === "PASSWORD_RECOVERY" || event === "MFA_CHALLENGE_VERIFIED") return "none";
    if (event === "USER_UPDATED") return "profile";
    if (identity === next) return "none";
    identity = next;
    return next ? "signed-in" : "signed-out";
  };
}