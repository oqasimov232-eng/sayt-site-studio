import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const visualProductsQuery = queryOptions({ queryKey: ["visual-products"], staleTime: 600_000, queryFn: async () => {
  const { data, error } = await supabase.from("game_visual_products").select("*").order("created_at");
  if (error) throw error;
  return data;
} });
export const avatarsQuery = queryOptions({ queryKey: ["player-avatars"], staleTime: 300_000, queryFn: async () => {
  const { data, error } = await supabase.from("player_avatars").select("*");
  if (error) throw error;
  return data;
} });
export const playerAvatarQuery = (userId: string) => queryOptions({ queryKey: ["player-avatars", userId], staleTime: 300_000, queryFn: async () => {
  const { data, error } = await supabase.from("player_avatars").select("image_url,product_id,user_id").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data;
} });
export const giftsQuery = (userId: string) => queryOptions({ queryKey: ["gifts", userId], queryFn: async () => {
  const { data, error } = await supabase.from("player_gifts").select("id,image_url,note,created_at,sender_id,profiles!player_gifts_sender_id_fkey(id,login,level)").eq("recipient_id", userId).order("created_at", { ascending: false });
  if (error) throw error;
  return data;
} });