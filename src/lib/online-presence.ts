import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { onlineQuery } from "./game-data";
import { updateOnlinePresence } from "./online-players";

// Only the open online list subscribes; known rows update without another read.
export function subscribeOnlinePresence(cache: QueryClient) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let subscribed = false;
  const refresh = () => {
    if (timer !== undefined) return;
    timer = setTimeout(() => {
      timer = undefined;
      void cache.invalidateQueries({ queryKey: onlineQuery.queryKey });
    }, 250);
  };
  const channel = supabase.channel(`online-${crypto.randomUUID()}`)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "player_presence" }, ({ new: row }) => {
      const userId: unknown = row["user_id"];
      const lastSeen: unknown = row["last_seen"];
      if (typeof userId !== "string" || typeof lastSeen !== "string" || !Number.isFinite(Date.parse(lastSeen))) return;
      const players = cache.getQueryData(onlineQuery.queryKey);
      if (!players?.some(player => player.user_id === userId)) { refresh(); return; }
      cache.setQueryData(onlineQuery.queryKey, updateOnlinePresence(players, userId, lastSeen));
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "player_presence" }, refresh)
    .subscribe(status => {
      if (status !== "SUBSCRIBED") return;
      const state = cache.getQueryState(onlineQuery.queryKey);
      if (subscribed || (state && state.fetchStatus !== "fetching" && (state.isInvalidated || Date.now() - state.dataUpdatedAt > 10_000))) refresh();
      subscribed = true;
    });
  return () => {
    if (timer !== undefined) clearTimeout(timer);
    void supabase.removeChannel(channel);
  };
}