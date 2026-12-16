import { useEffect, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { gameHeartbeat } from "@/lib/game-time.functions";
import { ONLINE_WINDOW_MS } from "@/lib/game-time";
import { PLAYER_PRESENCE_REFRESH_EVENT, watchPlayerActivity } from "@/lib/player-activity";
import { PlayerAccessRecorder } from "@/components/player-access-recorder";

export function PlayerActivityGuard({ children }: { children: ReactNode }) {
  const cache = useQueryClient();
  const heartbeat = useServerFn(gameHeartbeat);
  const { data: user } = useQuery({ queryKey: ["zombie-guard-session"], queryFn: async () => (await supabase.auth.getSession()).data.session?.user ?? null, retry: false, staleTime: 60_000 });
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    let stopped = false;
    let sending = false;
    let lastSent = 0;
    // Inactivity pauses presence only: retain the session and current game page.
    const activity = watchPlayerActivity(userId, () => {}, window.localStorage, () => { void beat(); });
    const beat = async (force = false) => {
      const idleMs = activity.idleMs();
      if (stopped || sending || (!force && Date.now() - lastSent < 20_000) || idleMs >= ONLINE_WINDOW_MS || document.visibilityState !== "visible") return;
      sending = true;
      lastSent = Date.now();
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
    const onActivity = (event: Event) => { if (event.isTrusted) void beat(); };
    const onPresenceRefresh = () => { void beat(true); };
    const events = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"];
    events.forEach(name => document.addEventListener(name, onActivity, { passive: true, capture: true }));
    window.addEventListener(PLAYER_PRESENCE_REFRESH_EVENT, onPresenceRefresh);
    void beat();
    return () => { stopped = true; activity.stop(); events.forEach(name => document.removeEventListener(name, onActivity, true)); window.removeEventListener(PLAYER_PRESENCE_REFRESH_EVENT, onPresenceRefresh); };
  }, [cache, heartbeat, userId]);
  return <>{userId && <PlayerAccessRecorder key={userId} userId={userId} />}{children}</>;
}