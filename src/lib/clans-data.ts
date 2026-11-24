import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
export const clansQuery = queryOptions({ queryKey: ["clans"], queryFn: async () => {
  const { data, error } = await supabase.from("clans").select("*,clan_emblems(image_url),clan_members(user_id)").order("created_at");
  if (error) throw error;
  return data;
} });
export const clanQuery = (id: string) => queryOptions({ queryKey: ["clan", id], queryFn: async () => {
  const { data, error } = await supabase.from("clans").select("*,clan_emblems(image_url),profiles!clans_leader_id_fkey(id,login,level,side)").eq("id", id).single();
  if (error) throw error;
  return data;
} });
export const clanMembersQuery = (id: string) => queryOptions({ queryKey: ["clan-members", id], queryFn: async () => {
  const { data, error } = await supabase.from("clan_members").select("*,profiles(id,login,level,side,vip_until)").eq("clan_id", id).order("joined_at");
  if (error) throw error;
  return data;
} });
export const membershipQuery = (id: string) => queryOptions({ queryKey: ["membership", id], queryFn: async () => {
  const { data, error } = await supabase.from("clan_members").select("*,clans(name)").eq("user_id", id).maybeSingle();
  if (error) throw error;
  return data;
} });
export const clanRequestsQuery = (id: string) => queryOptions({ queryKey: ["clan-requests", id], queryFn: async () => {
  const { data, error } = await supabase.from("clan_requests").select("*,profiles(id,login,level,side,vip_until)").eq("clan_id", id).order("created_at");
  if (error) throw error;
  return data;
} });
export const clanEmblemsQuery = queryOptions({ queryKey: ["clan-emblems"], staleTime: 600_000, queryFn: async () => {
  const { data, error } = await supabase.from("clan_emblems").select("*").order("created_at");
  if (error) throw error;
  return data;
} });
export const clanBadgesQuery = queryOptions({ queryKey: ["clan-badges"], staleTime: 120_000, queryFn: async () => {
  const { data, error } = await supabase.rpc("player_clan_badges");
  if (error) throw error;
  return data;
} });
export const clanChatQuery = (id?: string) => queryOptions({ queryKey: ["clan-chat", id], enabled: !!id, refetchInterval: 5000, queryFn: async () => {
  if (!id) return [];
  const { data, error } = await supabase.from("clan_chat_messages").select("id,user_id,body,message_color,created_at,profiles(id,login,level,side,vip_until)").eq("clan_id", id).order("created_at", { ascending: false }).limit(50);
  if (error) throw error;
  return data;
} });