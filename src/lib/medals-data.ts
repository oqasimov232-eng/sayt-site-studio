import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const medalCatalogQuery = queryOptions({ queryKey: ["medal-catalog"], queryFn: async () => {
  const { data, error } = await supabase.from("game_medals").select("*").order("sort_order").order("created_at");
  if (error) throw error;
  return data;
} });

export const playerMedalsQuery = (userId: string) => queryOptions({ queryKey: ["player-medals", userId], queryFn: async () => {
  const { data, error } = await supabase.from("player_medals").select("id,awarded_at,medal_id,game_medals(id,name,reason,image_url)").eq("user_id", userId).order("awarded_at");
  if (error) throw error;
  return data;
} });

export const medalAwardQuery = (id: string) => queryOptions({ queryKey: ["medal-award", id], queryFn: async () => {
  const { data, error } = await supabase.from("player_medals").select("id,awarded_at,user_id,game_medals(name,reason,image_url),profiles!player_medals_user_id_fkey(id,login,level)").eq("id", id).single();
  if (error) throw error;
  return data;
} });

export const allAwardedMedalsQuery = queryOptions({ queryKey: ["medal-awards-all"], queryFn: async () => {
  const { data, error } = await supabase.from("player_medals").select("id,awarded_at,game_medals(name,image_url),profiles!player_medals_user_id_fkey(id,login,level)").order("awarded_at", { ascending: false }).limit(200);
  if (error) throw error;
  return data;
} });
