import { queryOptions } from "@tanstack/react-query";
import { readPvp, readShield, readPvpArena, readPvpWatch } from "./pvp.functions";
import { supabase } from "@/integrations/supabase/client";
export const pvpChatQuery = (battle:string) => queryOptions({queryKey:["pvp-chat",battle],staleTime:0,refetchInterval:3000,queryFn:async()=>{
  const {data,error}=await supabase.from("pvp_chat_messages").select("id,user_id,body,created_at,profiles(id,login,side,level)").eq("battle_id",battle).order("created_at",{ascending:false}).limit(50);
  if(error) throw new Error("Otaq mesajları yüklənmədi."); return data;
}});
export const pvpArenaQuery = queryOptions({ queryKey: ["pvp-arena"], queryFn: () => readPvpArena(), staleTime: 0, refetchInterval: 5000 });
export const pvpWatchQuery = (battle: string) => queryOptions({ queryKey: ["pvp-watch", battle], queryFn: () => readPvpWatch({ data: { battle } }), staleTime: 0 });
export const pvpQuery = (user: string, battle?: string) => queryOptions({
  queryKey: ["pvp", user, battle ?? "access"], queryFn: () => readPvp({ data: battle ? { battle } : {} }), staleTime: battle ? 1000 : 5000, refetchInterval: 3000, refetchOnWindowFocus: true, retry: 1,
});
export const shieldQuery = (target: string) => queryOptions({
  queryKey: ["shield", target], queryFn: () => readShield({ data: { target } }), staleTime: 0, refetchInterval: 5000,
});