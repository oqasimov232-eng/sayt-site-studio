import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CHAT_PAGE_SIZE } from "./list-rules";
export const chatPageQuery = (page = 1, clan?: string) => queryOptions({
  queryKey: [clan ? "clan-chat" : "chat", "page", clan ?? "general", page],
  staleTime: 5000,
  refetchInterval: false,
  placeholderData: keepPreviousData,
  queryFn: async () => {
    const columns = "id,user_id,body,message_color,created_at,profiles(id,login,level,side,vip_until)" as const;
    const query = clan
      ? supabase.from("clan_chat_messages").select(columns, { count: "exact" }).eq("clan_id", clan)
      : supabase.from("chat_messages").select(`${columns},system_link`, { count: "exact" });
    const { data, count, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: false }).range((page - 1) * CHAT_PAGE_SIZE, page * CHAT_PAGE_SIZE - 1);
    if (error) throw error;
    return { messages: data ?? [], pages: page === 1 && !data?.length ? 1 : Math.max(1, Math.ceil((count ?? 0) / CHAT_PAGE_SIZE)) };
  },
});