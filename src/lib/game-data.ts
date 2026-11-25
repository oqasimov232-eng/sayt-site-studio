import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { readGameTime } from "./game-time.functions";
import { bakuDate, playerIsOnline, ONLINE_WINDOW_MS } from "./game-time";

export const profileQuery = (id: string) => queryOptions({
  queryKey: ["profile", id],
  queryFn: async () => {
    const { data, error } = await supabase.from("profiles").select("*").eq("id", id).single();
    if (error) throw error;
    return data;
  },
});
export const onlineQuery = queryOptions({
  queryKey: ["online"], refetchInterval: 15000,
  queryFn: async () => {
    const now = await readGameTime();
    const { data, error } = await supabase.from("player_presence").select("user_id,last_seen,profiles(id,login,level,side,vip_until)").gte("last_seen", new Date(now - ONLINE_WINDOW_MS).toISOString()).order("last_seen", { ascending: false });
    if (error) throw error;
    return data;
  },
});
export const chatQuery = queryOptions({
  queryKey: ["chat"], refetchInterval: 5000,
  queryFn: async () => {
    const { data, error } = await supabase.from("chat_messages").select("id,user_id,body,message_color,created_at,profiles(id,login,level,side,vip_until)").order("created_at", { ascending: false }).limit(50);
    if (error) throw error;
    return data;
  },
});
export const equipmentQuery = (id: string) => queryOptions({ queryKey: ["equipment", id], queryFn: async () => {
  const { data, error } = await supabase.from("player_equipment").select("slot,equipped").eq("user_id", id);
  if (error) throw error;
  return data;
}});
export const equipmentSlots = [
  { slot: "helmet", label: "Debilqe", item: "Demir Debilqe" },
  { slot: "sword", label: "Sağ el", item: "Demir Qılınc" },
  { slot: "amulet", label: "Amulet", item: "Demir Amulet" },
  { slot: "armor", label: "Zireh", item: "Demir Zireh" },
  { slot: "belt", label: "Kemer", item: "Demir Kemer" },
  { slot: "gloves", label: "Elcek", item: "Demir Elcek" },
  { slot: "boots", label: "Ayaqqabı", item: "Demir Ayaqqabı" },
] as const;
export function gameHead(title: string, description: string) {
  return { meta: [{ title: `${title} — CLAN.AZ` }, { name: "description", content: description }, { property: "og:title", content: `${title} — CLAN.AZ` }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] };
}
export const systemUnreadQuery = (id: string) => queryOptions({
  queryKey: ["sysmsg", id, "unread"], staleTime: 30_000, refetchInterval: 30_000,
  queryFn: async () => {
    const { count, error } = await supabase.from("system_messages").select("id", { count: "exact", head: true }).eq("user_id", id).in("event_kind", ["friend", "auction"]).eq("is_read", false);
    if (error) throw error;
    return count ?? 0;
  },
});
export const systemMessagesQuery = (id: string, page = 1) => queryOptions({
  queryKey: ["sysmsg", id, "page", page], staleTime: 30_000, refetchInterval: 30000,
  queryFn: async () => {
    const offset = (page - 1) * 20;
    const { data, error } = await supabase.from("system_messages").select("id,body,is_read,created_at,friend_from").eq("user_id", id).in("event_kind", ["friend", "auction"]).order("created_at", { ascending: false }).order("id").range(offset, offset + 20);
    if (error) throw error;
    return { messages: (data ?? []).slice(0, 20), hasNext: (data?.length ?? 0) > 20 };
  },
});
export const presenceQuery = (id: string) => queryOptions({
  queryKey: ["presence", id], refetchInterval: 30000,
  queryFn: async () => {
    const [now, { data, error }] = await Promise.all([readGameTime(), supabase.from("player_presence").select("last_seen,today_date,today_seconds").eq("user_id", id).maybeSingle()]);
    if (error) throw error;
    return data ? { ...data, online: playerIsOnline(data.last_seen, now), server_day: bakuDate(now) } : null;
  },
});
export const arenaQuery = queryOptions({
  queryKey: ["arena"], refetchInterval: 10000,
  queryFn: async () => {
    const since = new Date((await readGameTime()) - 10 * 60 * 1000).toISOString();
    const { data, error } = await supabase.from("mob_battles").select("id,user_id,player_hp,player_max,mob_hp,mob_max,profiles(login,level,side),game_mobs(id,name,level)").eq("status", "active").gt("created_at", since).order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },
});
