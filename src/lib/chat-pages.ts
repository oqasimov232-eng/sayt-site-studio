import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CHAT_PAGE_SIZE } from "./list-rules";
export const chatPageQuery = (page = 1, clan?: string) => queryOptions({
  queryKey: [clan ? "clan-chat" : "chat", "page", clan ?? "general", page],
  staleTime: 5000,
  refetchInterval: page === 1 ? 5000 : false,
  placeholderData: keepPreviousData,
  queryFn: async () => {
    const columns = "id,user_id,body,message_color,created_at,profiles(id,login,level,side)" as const;
    const query = clan
      ? supabase.from("clan_chat_messages").select(columns, { count: "planned" }).eq("clan_id", clan)
      : supabase.from("chat_messages").select(columns, { count: "planned" });
    const { data, count, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: false }).range((page - 1) * CHAT_PAGE_SIZE, page * CHAT_PAGE_SIZE - 1);
    if (error) throw error;
    return { messages: data ?? [], pages: Math.max(1, Math.ceil((count ?? 0) / CHAT_PAGE_SIZE)) };
  },
});