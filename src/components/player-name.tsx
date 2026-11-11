import { createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isVip } from "@/lib/vip-rules";

const VipPlayers = createContext<Map<string, string | null>>(new Map());
export function VipPlayersProvider({ children }: { children: ReactNode }) {
  const { data } = useQuery({ queryKey: ["vip-players"], refetchInterval: 30000, queryFn: async () => {
    const { data, error } = await supabase.from("profiles").select("id,vip_until").gt("vip_until", new Date().toISOString());
    if (error) throw error;
    return data;
  } });
  return <VipPlayers.Provider value={new Map(data?.map(p => [p.id, p.vip_until]))}>{children}</VipPlayers.Provider>;
}
export function PlayerName({ player, id, children }: { player?: { id?: string; login?: string; level?: number; side?: string; vip_until?: string | null } | null | undefined; id?: string | undefined; children?: ReactNode }) {
  const players = useContext(VipPlayers);
  const until = player?.vip_until ?? players.get(id ?? player?.id ?? "");
  const side = player?.side === "vampir" ? "game-vampire-name" : "game-player-name";
  return <span className={`${side}${isVip(until) ? " vip-nick" : ""}`}>{children ?? <>{player?.login}{player?.level !== undefined && <> [{player.level}]</>}</>}</span>;
}