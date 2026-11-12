import { useEffect, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { gameHeartbeat } from "@/lib/game-time.functions";
import { ONLINE_WINDOW_MS } from "@/lib/game-time";
import { activityKey, watchPlayerActivity } from "@/lib/player-activity";

export function PlayerActivityGuard({ children }: { children: ReactNode }) {
  const cache = useQueryClient();
  const navigate = useNavigate();
  const heartbeat = useServerFn(gameHeartbeat);
  const { data: user } = useQuery({ queryKey: ["zombie-guard-session"], queryFn: async () => (await supabase.auth.getSession()).data.session?.user ?? null, retry: false, staleTime: 60_000 });
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    let stopped = false;
    let sending = false;
    const activity = watchPlayerActivity(userId, () => {
      stopped = true;
      // Expiry is a local sign-out, not a castle departure or battle action.
      void (async () => {
        try { await supabase.auth.signOut({ scope: "local" }); }
        finally { localStorage.removeItem(activityKey(userId)); cache.clear(); await navigate({ to: "/", replace: true, ignoreBlocker: true }); }
      })();
    });
    const beat = async () => {
      const idleMs = activity.idleMs();
      if (stopped || sending || idleMs >= ONLINE_WINDOW_MS || document.visibilityState !== "visible") return;
      sending = true;
      try {
        const now = await heartbeat({ data: { idleMs: Math.floor(idleMs) } });
        if (stopped) return;
        cache.setQueryData(["game-heartbeat", userId], now);
        void cache.invalidateQueries({ queryKey: ["online"] });
        void cache.invalidateQueries({ queryKey: ["presence", userId] });
        void cache.invalidateQueries({ queryKey: ["mail-online", userId] });
      } catch { /* A network failure does not count as activity. */ }
      finally { sending = false; }
    };
    const resume = () => { if (document.visibilityState === "visible") void beat(); };
    document.addEventListener("visibilitychange", resume);
    void beat();
    const timer = window.setInterval(beat, 30_000);
    return () => { stopped = true; activity.stop(); clearInterval(timer); document.removeEventListener("visibilitychange", resume); };
  }, [cache, heartbeat, navigate, userId]);
  return children;
}